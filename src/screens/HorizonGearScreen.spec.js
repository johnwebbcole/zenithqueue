import { render } from 'svelte/server'
import { expect, test, vi } from 'vitest'

// The screen reads what is saved on this device as soon as it is imported.
vi.hoisted(() => vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} }))

const { settings } = await import('../state.svelte.js')
const { default: HorizonGearScreen } = await import('./HorizonGearScreen.svelte')

const text = () => render(HorizonGearScreen).body.replace(/\s+/g, ' ')
const disclaimer = 'Observer Pro’s maker didn’t make or endorse ZenithQueue.'

test('says Observer Pro has no part in it, where its files are imported (D-35)', () => {
  expect(text()).toContain(disclaimer)
})

test('offers to draw a tree line when there is none', () => {
  expect(text()).toContain('Start with an open horizon')
})

test('still says so once a tree line is imported', () => {
  settings.horizons = [{ id: 'a', name: 'Made up', points: [{ az: 0, alt: 10 }, { az: 180, alt: 20 }] }]
  settings.horizonId = 'a'
  expect(text()).toContain(disclaimer)
})

test('links to the credits page at the bottom (D-35)', () => {
  expect(text().trim()).toMatch(/href="#credits">Credits and licenses<\/a><\/p>(<!--.*?-->|\s)*$/)
})

test('offers to edit the tree line in use, and not to draw another', () => {
  expect(text()).toContain('aria-label="Edit Made up"')
  expect(text()).not.toContain('Start with an open horizon')
})
