import { expect, test } from 'vitest'
import {
  addMask,
  findMask,
  loadSettings,
  maskInUse,
  removeMask,
  renameMask,
  replaceMask,
  saveSettings,
  toSettings,
  unusedName,
} from './settings.js'

/** @param {Record<string, string>} [items] */
const memoryStore = (items = {}) => ({
  getItem: (/** @type {string} */ key) => items[key] ?? null,
  setItem: (/** @type {string} */ key, /** @type {string} */ value) => void (items[key] = value),
})
const settings = {
  site: { name: 'Test', lat: 1, lon: 2, elevM: 3, tz: 'UTC' },
  horizons: [{ id: 'mask-1', name: 'Trees', points: [{ az: 0, alt: 10 }] }],
  horizonId: 'mask-1',
}
const empty = { site: null, horizons: [], horizonId: null }

test('settings survive a save and load', () => {
  const store = memoryStore()
  saveSettings(store, settings)
  expect(loadSettings(store)).toEqual(settings)
})
test('starts empty when nothing is saved', () => {
  expect(loadSettings(memoryStore())).toEqual(empty)
})
test('starts empty when the saved text is damaged', () => {
  expect(loadSettings(memoryStore({ 'zenithqueue.settings': '{oops' }))).toEqual(empty)
})
test('keeps saved fields it does not know, so a restored file loses nothing', () => {
  const store = memoryStore()
  const later = { ...settings, gear: 'later' }
  saveSettings(store, later)
  expect(loadSettings(store)).toEqual(later)
})
test('ignores saved JSON that is not an object', () => {
  expect(loadSettings(memoryStore({ 'zenithqueue.settings': '"ab"' }))).toEqual(empty)
})

const summer = [{ az: 0, alt: 40 }]
const winter = [{ az: 0, alt: 15 }]
const two = () => addMask(addMask(toSettings(null), 'Summer', summer), 'Winter', winter)

test('an older saved tree line becomes a list of one, in use', () => {
  const old = { site: settings.site, horizon: { name: 'Trees', points: summer } }
  const upgraded = loadSettings(memoryStore({ 'zenithqueue.settings': JSON.stringify(old) }))
  expect(upgraded).toEqual({
    site: settings.site,
    horizons: [{ id: 'mask-1', name: 'Trees', points: summer }],
    horizonId: 'mask-1',
  })
  expect(upgraded).not.toHaveProperty('horizon')
  expect(toSettings(upgraded)).toEqual(upgraded)
})

test('an older tree line with no name is still kept', () => {
  expect(maskInUse(toSettings({ horizon: { points: summer } }))).toMatchObject({ name: 'Tree line', points: summer })
})

test('older settings with no tree line have no masks', () => {
  expect(toSettings({ site: settings.site, horizon: null })).toEqual({ ...empty, site: settings.site })
})

test('a tree line an older app saved beside the list is added and used, without losing the list', () => {
  const mixed = toSettings({ ...two(), horizon: { name: 'Summer', points: [{ az: 0, alt: 22 }] } })
  expect(mixed.horizons.map((m) => m.name)).toEqual(['Summer', 'Winter', 'Summer 2'])
  expect(maskInUse(mixed)?.points).toEqual([{ az: 0, alt: 22 }])
})

test('a tree line the list already holds is not added twice', () => {
  const mixed = toSettings({ ...two(), horizon: { name: 'Summer', points: summer } })
  expect(mixed.horizons).toHaveLength(2)
  expect(maskInUse(mixed)?.name).toBe('Summer')
})

test.each([
  ['a list that is not one', { horizons: 'oops', horizonId: 7 }],
  ['entries with no points', { horizons: [null, 4, { id: 'a', name: 'x' }, { id: 'b', points: [] }] }],
  ['a tree line with no points', { horizon: { name: 'x' } }],
])('corrupt data is left out: %s', (_, saved) => {
  expect(toSettings(saved)).toEqual(empty)
})

test('corrupt parts do not take the good masks with them', () => {
  const result = toSettings({
    horizons: [{ points: summer }, { id: 'mask-1', name: 'Winter', points: winter }, null],
    horizonId: 'gone',
    horizon: 'oops',
  })
  expect(result.horizons.map((m) => m.name)).toEqual(['Tree line', 'Winter'])
  expect(new Set(result.horizons.map((m) => m.id)).size).toBe(2)
  expect(result.horizonId).toBe(result.horizons[0]?.id)
})

test('adding a mask keeps the others and uses the new one', () => {
  const result = two()
  expect(result.horizons.map((m) => m.name)).toEqual(['Summer', 'Winter'])
  expect(maskInUse(result)?.name).toBe('Winter')
})

test('no mask is in use when there are none', () => {
  expect(maskInUse(toSettings(null))).toBeNull()
})

test('finds a mask by name, whatever the case and outer spaces', () => {
  expect(findMask(two(), ' summer ')?.name).toBe('Summer')
  expect(findMask(two(), 'Autumn')).toBeNull()
})

test('a second mask of the same name is numbered', () => {
  expect(unusedName(two(), 'Summer')).toBe('Summer 2')
  expect(unusedName(addMask(two(), 'Summer 2', summer), 'Summer')).toBe('Summer 3')
  expect(unusedName(two(), 'Autumn')).toBe('Autumn')
})

test('replacing a mask keeps its place and name, and uses it', () => {
  const before = two()
  const result = replaceMask(before, before.horizons[0]?.id ?? '', winter)
  expect(result.horizons.map((m) => m.name)).toEqual(['Summer', 'Winter'])
  expect(maskInUse(result)).toMatchObject({ name: 'Summer', points: winter })
})

test('renames a mask, trimming spaces', () => {
  const before = two()
  const id = before.horizons[0]?.id ?? ''
  expect(renameMask(before, id, ' Leaves ').horizons[0]?.name).toBe('Leaves')
  expect(renameMask(before, id, 'summer').horizons[0]?.name).toBe('summer')
})

test.each(['', '   ', 'winter'])('refuses to rename a mask to "%s"', (name) => {
  const before = two()
  expect(() => renameMask(before, before.horizons[0]?.id ?? '', name)).toThrow()
})

test('removing the mask in use picks another', () => {
  const before = two()
  const result = removeMask(before, before.horizonId ?? '')
  expect(maskInUse(result)?.name).toBe('Summer')
})

test('removing a mask that is not in use leaves the choice alone', () => {
  const before = two()
  expect(removeMask(before, before.horizons[0]?.id ?? '').horizonId).toBe(before.horizonId)
})

test('removing the last mask leaves none', () => {
  const one = addMask(toSettings(null), 'Summer', summer)
  expect(removeMask(one, one.horizonId ?? '')).toEqual(empty)
})
