import { render } from 'svelte/server'
import { describe, expect, test, vi } from 'vitest'

// The screen reads what is saved on this device as soon as it is imported.
vi.hoisted(() => vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} }))

const support = vi.hoisted(() => ({ secure: true, camera: true, motion: true, touch: false }))
vi.mock('../platform/motion.js', async (original) => ({ ...(await original()), traceSupport: () => support }))

const { settings } = await import('../state.svelte.js')
const { default: HorizonGearScreen } = await import('./HorizonGearScreen.svelte')

const text = () => render(HorizonGearScreen).body.replace(/\s+/g, ' ')
const disclaimer = 'Observer Pro’s maker didn’t make or endorse ZenithQueue.'

test('says Observer Pro has no part in it, where its files are imported (D-35)', () => {
  expect(text()).toContain(disclaimer)
})

test('offers to draw a tree line when there is none, and nothing to save', () => {
  expect(text()).toContain('Start with an open horizon')
  expect(text()).not.toContain('Save as a file')
})

test('still says so once a tree line is imported', () => {
  settings.horizons = [{ id: 'a', name: 'Made up', points: [{ az: 0, alt: 10 }, { az: 180, alt: 20 }] }]
  settings.horizonId = 'a'
  expect(text()).toContain(disclaimer)
})

test('has the Astrospheric key box, with the forecast off too', () => {
  expect(text()).toContain('Use my Astrospheric Pro key')
  expect(text()).toContain('type="password"')
})

test('links to the credits page at the bottom (D-35)', () => {
  expect(text().trim()).toMatch(/href="#credits">Credits and licenses<\/a><\/p>(<!--.*?-->|\s)*$/)
})

test('offers to edit the tree line in use, and not to draw another', () => {
  expect(text()).toContain('aria-label="Edit Made up"')
  expect(text()).not.toContain('Start with an open horizon')
})

test('offers to save the tree line in use as a file', () => {
  expect(text()).toContain('aria-label="Save as a file: Made up"')
})

describe('tracing with the phone', () => {
  const button = /<button[^>]*>Trace with this phone<\/button>/
  const found = () => text().match(button)?.[0]
  const site = { name: 'Chicago', lat: 41.9, lon: -87.6, elevM: 180, tz: 'America/Chicago' }

  test('is not offered on a laptop', () => {
    expect(found()).toBeUndefined()
  })
  test('asks for a site first, and still answers a tap', () => {
    support.touch = true
    expect(found()).not.toContain('disabled')
    expect(text()).toContain('Set your site first.')
  })
  test('is offered on a phone with a site', () => {
    settings.site = site
    expect(found()).not.toContain('disabled')
    expect(text()).not.toContain('Set your site first.')
  })
  test('says what is missing', () => {
    support.camera = false
    expect(found()).not.toContain('disabled')
    expect(text()).toContain('Tracing needs a camera')
    support.camera = true
  })
  test('only a trace whose north is from the compass says so', () => {
    expect(text()).not.toContain('North from the compass')
    settings.horizons = [{ id: 'a', name: 'Traced', points: [{ az: 0, alt: 10 }], compassNorth: true }]
    expect(text()).toContain('North from the compass')
  })
  const check = () => text().match(/<button[^>]*>Check north<\/button>/)?.[0]
  test('offers to check north only on a mask marked as from the compass', () => {
    support.touch = true
    expect(check()).toBeDefined()
    expect(check()).not.toContain('disabled')
    settings.horizons = [{ id: 'a', name: 'Imported', points: [{ az: 0, alt: 10 }] }]
    expect(check()).toBeUndefined()
  })
  test('and not on a laptop, where the line still shows', () => {
    support.touch = false
    settings.horizons = [{ id: 'a', name: 'Traced', points: [{ az: 0, alt: 10 }], compassNorth: true }]
    expect(text()).toContain('North from the compass')
    expect(check()).toBeUndefined()
  })
})
