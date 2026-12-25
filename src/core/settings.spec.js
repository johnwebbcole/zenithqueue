import { expect, test } from 'vitest'
import { loadSettings, saveSettings } from './settings.js'

/** @param {Record<string, string>} [items] */
const memoryStore = (items = {}) => ({
  getItem: (/** @type {string} */ key) => items[key] ?? null,
  setItem: (/** @type {string} */ key, /** @type {string} */ value) => void (items[key] = value),
})
const settings = {
  site: { name: 'Test', lat: 1, lon: 2, elevM: 3, tz: 'UTC' },
  horizon: { name: 'Trees', points: [{ az: 0, alt: 10 }] },
}

test('settings survive a save and load', () => {
  const store = memoryStore()
  saveSettings(store, settings)
  expect(loadSettings(store)).toEqual(settings)
})
test('starts empty when nothing is saved', () => {
  expect(loadSettings(memoryStore())).toEqual({ site: null, horizon: null })
})
test('starts empty when the saved text is damaged', () => {
  expect(loadSettings(memoryStore({ 'zenithqueue.settings': '{oops' }))).toEqual({
    site: null,
    horizon: null,
  })
})
