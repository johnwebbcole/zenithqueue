import { render } from 'svelte/server'
import { describe, expect, test, vi } from 'vitest'

// The screens read what is saved on this device as soon as they are imported. This one has a city
// center and an open horizon, and is from a new user, whose lists of gear were saved empty.
vi.hoisted(() => {
  const saved = /** @type {Record<string, string>} */ ({
    'zenithqueue.settings': JSON.stringify({
      site: { name: 'Chicago', lat: 41.8781, lon: -87.6298, elevM: 180, tz: 'America/Chicago' },
      horizons: [{ id: 'open', name: 'Open', points: [{ az: 0, alt: 0 }] }],
      horizonId: 'open',
      rigs: [],
      filters: [],
    }),
  })
  vi.stubGlobal('localStorage', { getItem: (/** @type {string} */ key) => saved[key] ?? null, setItem: () => {} })
})

const support = { secure: true, camera: true, motion: true, touch: false }
vi.mock('../platform/motion.js', async (original) => ({ ...(await original()), traceSupport: () => support }))

const { default: HorizonGearScreen } = await import('./HorizonGearScreen.svelte')
const { default: NextUpScreen } = await import('./NextUpScreen.svelte')
const { default: TargetDetailScreen } = await import('./TargetDetailScreen.svelte')
const { default: TargetsScreen } = await import('./TargetsScreen.svelte')
const { default: TonightScreen } = await import('./TonightScreen.svelte')
const { gear, loadDevDefaults, setGear, settings } = await import('../state.svelte.js')
const { exampleGear, withGear } = await import('../core/settings.js')

const plain = (/** @type {string} */ html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
const screens = {
  Tonight: () => plain(render(TonightScreen).body),
  Targets: () => plain(render(TargetsScreen).body),
  'Next up': () => plain(render(NextUpScreen).body),
  'Target detail': () => plain(render(TargetDetailScreen, { props: { id: 'm76' } }).body),
  'Horizon and gear': () => plain(render(HorizonGearScreen).body),
}
/** @param {import('../core/settings.js').Gear} lists */
const use = (lists) => setGear(withGear(settings, lists))

describe('with a site and a tree line but no gear', () => {
  test.each([
    ['Tonight', 'needs a scope and a filter.'],
    ['Targets', 'needs a scope and a filter.'],
    ['Next up', 'needs a scope and a filter.'],
    ['Target detail', 'needs a scope.'],
  ])('%s names what is missing', (name, missing) => {
    expect(screens[/** @type {keyof typeof screens} */ (name)]()).toContain(missing)
  })

  test('no screen shows the example’s gear', () => {
    for (const [name, text] of Object.entries(screens)) expect(text(), name).not.toMatch(/EdgeHD|FLT 91|Optolong|Antlia|Askar/)
  })

  test('the setup page offers all four ways to get some', () => {
    const body = screens['Horizon and gear']()
    for (const words of ['No scope is set up', 'No filter is set up', 'Add a scope', 'Add a filter']) expect(body).toContain(words)
    for (const words of ['Load gear from a file', 'Load example gear']) expect(body).toContain(words)
  })
})

test('with a scope alone, a target can be drawn but not planned', () => {
  use({ ...exampleGear(), filters: [] })
  expect(screens['Tonight']()).toContain('needs a filter.')
  expect(screens['Targets']()).toContain('needs a filter.')
  expect(screens['Next up']()).toContain('needs a filter.')
  expect(screens['Target detail']()).not.toContain('ZenithQueue needs')
})

test('once gear is loaded, every screen uses it', () => {
  use(exampleGear())
  expect(screens['Tonight']()).toContain('EdgeHD 8')
  expect(screens['Tonight']()).toContain('FLT 91')
  expect(screens['Next up']()).toContain('Choose tonight’s scope first.')
})

test('a development machine loads the example gear when there is none, and leaves other gear alone', async () => {
  use({ rigs: [], filters: [] })
  await loadDevDefaults()
  expect(gear().rigs.map(({ id }) => id)).toEqual(['f10', 'f4'])
  use({ rigs: exampleGear().rigs.slice(1), filters: [] })
  await loadDevDefaults()
  expect(gear()).toMatchObject({ rigs: [{ id: 'f4' }], filters: [] })
})
