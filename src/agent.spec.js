import { render } from 'svelte/server'
import { beforeEach, describe, expect, test, vi } from 'vitest'

const { saved, held } = vi.hoisted(() => {
  const saved = /** @type {Record<string, string>} */ ({})
  vi.stubGlobal('localStorage', {
    getItem: (/** @type {string} */ key) => saved[key] ?? null,
    setItem: (/** @type {string} */ key, /** @type {string} */ value) => void (saved[key] = value),
  })
  /** The tools a pretend Chrome holds. @type {Map<string, any>} */
  const held = new Map()
  vi.stubGlobal('document', {
    modelContext: {
      registerTool: async (/** @type {any} */ tool, /** @type {any} */ { signal }) => {
        held.set(tool.name, tool)
        signal.addEventListener('abort', () => held.delete(tool.name))
      },
    },
  })
  return { saved, held }
})
vi.mock('./platform/motion.js', async (original) => ({
  ...(await original()),
  traceSupport: () => ({ secure: true, camera: true, motion: true, touch: false }),
}))
vi.mock('./platform/persist.js', () => ({ askToKeep: async () => true, isKept: async () => true }))

const { agent, dismissChanges, dropOvertaken, setAgentAccess, startAgents, undoChange } = await import('./agent.svelte.js')
const { nights, restoreSettings, settings } = await import('./state.svelte.js')
const { exampleGear, loadAgentAccess } = await import('./core/settings.js')
const { fromBackup, toBackup } = await import('./core/backup.js')
const { default: App } = await import('./App.svelte')
const { default: HorizonGearScreen } = await import('./screens/HorizonGearScreen.svelte')

const chicago = { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' }
const scope = { name: '80 mm f/6', focalMm: 480, apertureMm: 80, camera: 'ASI533MC Pro', wPx: 3008, hPx: 3008, pixelUm: 3.76 }
const call = (/** @type {string} */ name, /** @type {object} */ input = {}) => held.get(name).execute(input)

test('is off until turned on', () => {
  expect(agent.on).toBe(false)
  expect(held.size).toBe(0)
  expect(loadAgentAccess(localStorage)).toBe(false)
})

describe('turned on', () => {
  beforeEach(() => {
    setAgentAccess(false)
    dismissChanges()
    Object.assign(settings, { site: null, horizons: [], horizonId: null, rigs: [], filters: [] })
    nights.choices = []
    setAgentAccess(true)
  })

  test('offers every tool, and turning it off takes them away at once', () => {
    expect(held.size).toBe(7)
    setAgentAccess(false)
    expect(held.size).toBe(0)
    expect(saved['zenithqueue.agent']).toBe('off')
  })

  test('a call that arrives after it is turned off does nothing', async () => {
    const late = held.get('set_site')
    setAgentAccess(false)
    expect(await late.execute(chicago)).toMatchObject({ ok: false })
    expect(settings.site).toBeNull()
  })

  test('what an agent sets is what the app has, from an empty app to a night', async () => {
    expect((await call('get_setup')).missing).toHaveLength(4)
    await call('set_site', chicago)
    const { scopeId } = await call('save_scope', scope)
    await call('save_filter', { name: 'Clear', passes: ['broadband'] })
    settings.horizons = [{ id: 'm', name: 'Made up', points: [{ az: 0, alt: 10 }] }]
    settings.horizonId = 'm'
    await call('set_night', { date: '2027-01-08', seeing: 'poor', scopeId })
    expect(settings.site).toEqual(chicago)
    expect(settings.rigs).toMatchObject([{ id: scopeId, name: '80 mm f/6' }])
    expect(nights.choices).toEqual([{ date: '2027-01-08', rigId: scopeId, seeing: 'poor' }])
    const plan = await call('get_night_plan', { date: '2027-01-08' })
    expect(plan).toMatchObject({ ok: true, seeing: 'poor', suggested: { scopeId }, scopes: [{ chosen: true }] })
    expect(plan.scopes[0].targets.length).toBeGreaterThan(0)
  })

  test('Undo reverses only the last change, then the one before it', async () => {
    await call('set_site', chicago)
    await call('save_scope', scope)
    undoChange()
    expect(settings.rigs).toEqual([])
    expect(settings.site).toEqual(chicago)
    expect(agent.changes.map(({ text }) => text)).toEqual(['An agent saved a site'])
    undoChange()
    expect(settings.site).toBeNull()
    expect(agent.changes).toEqual([])
    expect(undoChange).not.toThrow()
  })

  test('Undo goes away once the person changes the same thing, and stays gone', async () => {
    await call('set_site', chicago)
    settings.site = { ...chicago, lat: 40 }
    dropOvertaken()
    expect(agent.changes).toEqual([])
    settings.site = { ...chicago }
    dropOvertaken()
    expect(agent.changes).toEqual([])
    undoChange()
    expect(settings.site).toEqual(chicago)
  })

  test('a failure in the app says nothing of what failed', async () => {
    Object.assign(settings, { ...exampleGear(), site: { ...chicago, tz: 'Quillfeather/Paddock' }, horizons: [{ id: 'm', name: 'M', points: [{ az: 0, alt: 1 }] }], horizonId: 'm' })
    const answer = await call('get_night_plan', { date: '2027-01-08' })
    expect(answer.ok).toBe(false)
    expect(JSON.stringify(answer)).not.toContain('Quillfeather')
  })

  test('isn’t in a backup, and restoring one turns it neither on nor off', () => {
    const file = toBackup(structuredClone({ ...settings }), new Date())
    expect(file).not.toMatch(/agent/i)
    // Even one edited to say so.
    const edited = JSON.parse(file)
    edited.settings = { ...edited.settings, agent: 'on', agentAccess: true }
    const read = fromBackup(JSON.stringify(edited))
    if (!read.settings) throw new Error('Not read')
    restoreSettings(read.settings, read.exported)
    expect(agent.on).toBe(true)
    setAgentAccess(false)
    restoreSettings(read.settings, read.exported)
    expect(agent.on).toBe(false)
    expect(loadAgentAccess(localStorage)).toBe(false)
    expect(held.size).toBe(0)
  })
})

test('the section shows only in a browser that has WebMCP', () => {
  expect(render(HorizonGearScreen).body).toContain('Let an AI agent use this app')
  agent.supported = false
  expect(render(HorizonGearScreen).body).not.toContain('AI agent')
  agent.supported = true
})

test('turning it off in another window takes the tools from this one', () => {
  /** @type {() => void} */
  let stored = () => {}
  vi.stubGlobal('addEventListener', (/** @type {string} */ type, /** @type {() => void} */ heard) => {
    if (type === 'storage') stored = heard
  })
  saved['zenithqueue.agent'] = 'on'
  agent.on = true
  startAgents()
  expect(held.size).toBe(7)
  saved['zenithqueue.agent'] = 'off'
  stored()
  expect(agent.on).toBe(false)
  expect(held.size).toBe(0)
})

test('what an agent changed is said on every screen', async () => {
  setAgentAccess(true)
  dismissChanges()
  await call('save_scope', scope)
  vi.stubGlobal('history', { state: null })
  for (const screen of ['tonight', 'targets', 'next', 'setup', 'credits']) {
    vi.stubGlobal('location', { hash: `#${screen}`, href: '' })
    expect(render(App).body, screen).toContain('An agent added the scope 80 mm f/6')
  }
})
