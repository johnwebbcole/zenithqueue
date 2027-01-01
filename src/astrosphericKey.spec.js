import { render } from 'svelte/server'
import { expect, test, vi } from 'vitest'

/** Made up, and plainly so. */
const KEY = 'MADE-UP-KEY-not-real'

const { saved, held } = vi.hoisted(() => {
  const saved = /** @type {Record<string, string>} */ ({})
  vi.stubGlobal('localStorage', {
    getItem: (/** @type {string} */ key) => saved[key] ?? null,
    setItem: (/** @type {string} */ key, /** @type {string} */ value) => void (saved[key] = value),
    removeItem: (/** @type {string} */ key) => void delete saved[key],
  })
  /** The tools a pretend Chrome holds. @type {Map<string, any>} */
  const held = new Map()
  vi.stubGlobal('document', {
    visibilityState: 'visible',
    modelContext: { registerTool: async (/** @type {any} */ tool) => void held.set(tool.name, tool) },
  })
  return { saved, held }
})
vi.mock('./platform/motion.js', async (original) => ({
  ...(await original()),
  traceSupport: () => ({ secure: true, camera: true, motion: true, touch: false }),
}))
vi.mock('./platform/persist.js', () => ({ askToKeep: async () => true, isKept: async () => true }))
vi.mock('./platform/saveFile.js', () => ({ saveFile: vi.fn(async () => true) }))

const { saveFile } = await import('./platform/saveFile.js')
const { setAgentAccess } = await import('./agent.svelte.js')
const { exportSettings } = await import('./backup.svelte.js')
const { exampleGear } = await import('./core/settings.js')
const { fromBackup } = await import('./core/backup.js')
const state = await import('./state.svelte.js')
const { default: TonightScreen } = await import('./screens/TonightScreen.svelte')
const { default: TargetDetailScreen } = await import('./screens/TargetDetailScreen.svelte')
const { default: HorizonGearScreen } = await import('./screens/HorizonGearScreen.svelte')

const site = { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' }
Object.assign(state.settings, {
  ...{ site, cloudForecast: true, ...exampleGear() },
  ...{ horizons: [{ id: 'm', name: 'Made up', points: [{ az: 0, alt: 10 }] }], horizonId: 'm' },
})
expect(state.setAstrosphericKey(KEY)).toBe(true)

test('the key is in its own place in the store, and nowhere in the settings', () => {
  expect(saved['zenithqueue.astrospheric-key']).toContain(KEY)
  const others = Object.entries(saved).filter(([name]) => name !== 'zenithqueue.astrospheric-key')
  expect(JSON.stringify(others)).not.toContain(KEY)
  expect(JSON.stringify(state.settings)).not.toContain(KEY)
})

test('saving it agrees to nothing about Canada’s weather service', () => {
  expect(state.settings.seeingForecast).toBeUndefined()
  expect(state.shownForecast().seeing.agreed).toBeUndefined()
})

test('no backup has it, and restoring one leaves it alone', async () => {
  await exportSettings()
  const file = vi.mocked(saveFile).mock.lastCall?.[0]
  const text = (await file?.text()) ?? ''
  expect(text).toContain('Chicago')
  expect(text).not.toContain(KEY)
  expect(JSON.stringify(state.backup)).not.toContain(KEY)
  const { settings, exported, error } = fromBackup(text)
  if (error !== null) throw new Error(error)
  state.restoreSettings(settings, exported)
  expect(state.hasAstrosphericKey()).toBe(true)
})

test('what a screen is given, and every screen with the choice, lacks it', () => {
  expect(JSON.stringify(state.shownForecast())).not.toContain(KEY)
  expect(state.shownForecast().own).toMatchObject({ saved: true, failure: null })
  for (const [screen, props] of /** @type {[any, object][]} */ ([[TonightScreen, {}], [TargetDetailScreen, { id: 'm42' }], [HorizonGearScreen, {}]])) {
    expect(render(screen, { props }).body).not.toContain(KEY)
  }
  expect(render(TargetDetailScreen, { props: { id: 'm42' } }).body).toContain('Key saved.')
  expect(render(HorizonGearScreen).body).toContain('Key saved.')
})

test('no answer from an agent’s tools has it, or says there is one', async () => {
  setAgentAccess(true)
  const date = '2027-01-08'
  const scopeId = state.gear().rigs[0]?.id
  expect(held.size).toBe(7)
  for (const tool of held.values()) {
    for (const input of [{}, { date, scopeId }, { date, key: 'zenithqueue.astrospheric-key' }]) {
      const answer = JSON.stringify(await tool.execute(input)) ?? ''
      expect(answer).not.toContain(KEY)
      expect(answer).not.toMatch(/astrospheric-key|own key/i)
    }
  }
})

test('removing it leaves nothing of it', () => {
  state.forgetAstrosphericKey()
  expect(Object.keys(saved).filter((name) => name.includes('astrospheric'))).toEqual([])
  expect(JSON.stringify(saved)).not.toContain(KEY)
  expect(state.hasAstrosphericKey()).toBe(false)
})
