import { expect, test } from 'vitest'
import {
  addMask,
  choiceFor,
  findMask,
  loadChoices,
  loadSettings,
  maskInUse,
  removeMask,
  renameMask,
  replaceMask,
  saveChoices,
  subSecOf,
  saveSettings,
  toSettings,
  unusedName,
  withChoice,
  angleOf,
  withAngle,
  isGoal,
  withGoal,
  guessesOf,
  withGuess,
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

const choice = { rigId: 'f4', seeing: /** @type {const} */ ('poor') }

test('the night’s scope and seeing survive a reload', () => {
  const store = memoryStore()
  saveChoices(store, withChoice([], '2027-01-08', choice))
  expect(choiceFor(loadChoices(store), '2027-01-08')).toEqual(choice)
})

test('the choice does not carry to the next date', () => {
  const choices = withChoice([], '2027-01-08', choice)
  expect(choiceFor(choices, '2027-01-09')).toEqual({ rigId: null, seeing: 'average' })
})

test('one part of a choice is changed without losing the other', () => {
  const marked = withChoice([], '2027-01-08', { seeing: 'steady' })
  const chosen = withChoice(marked, '2027-01-08', { rigId: 'f10' })
  expect(choiceFor(chosen, '2027-01-08')).toEqual({ rigId: 'f10', seeing: 'steady' })
  expect(choiceFor(withChoice(chosen, '2027-01-08', { rigId: null }), '2027-01-08').rigId).toBeNull()
})

test('planning another date keeps tonight’s choice, and only the latest few are kept', () => {
  let choices = withChoice([], '2027-01-08', choice)
  choices = withChoice(choices, '2027-01-20', { rigId: 'f10' })
  expect(choiceFor(choices, '2027-01-08')).toEqual(choice)
  for (let day = 10; day < 20; day++) choices = withChoice(choices, `2027-02-${day}`, choice)
  expect(choices).toHaveLength(7)
  expect(choiceFor(choices, '2027-02-19')).toEqual(choice)
})

test('the choice is kept apart from the settings, so it asks for no backup', () => {
  const store = memoryStore()
  saveChoices(store, withChoice([], '2027-01-08', choice))
  expect(loadSettings(store)).toEqual(empty)
})

test('damaged or unknown saved choices are dropped', () => {
  const load = (/** @type {string} */ text) => loadChoices(memoryStore({ 'zenithqueue.nights': text }))
  expect(load('{oops')).toEqual([])
  expect(load('{"date":"2027-01-08"}')).toEqual([])
  expect(load('[null, 4, {"rigId":"f4"}, {"date":"2027-01-08","rigId":7,"seeing":"awful"}]')).toEqual([
    { date: '2027-01-08', rigId: null, seeing: 'average' },
  ])
})

test('keeps the temperature drop with its night only', () => {
  const store = memoryStore()
  const marked = withChoice(withChoice([], '2027-01-08', choice), '2027-01-08', { dropC: 6 })
  saveChoices(store, marked)
  expect(choiceFor(loadChoices(store), '2027-01-08')).toEqual({ ...choice, dropC: 6 })
  expect(choiceFor(marked, '2027-01-09').dropC).toBeUndefined()
})

test('drops a saved temperature drop that makes no sense', () => {
  const load = (/** @type {string} */ dropC) =>
    loadChoices(memoryStore({ 'zenithqueue.nights': `[{"date":"2027-01-08","dropC":${dropC}}]` }))[0]?.dropC
  expect([load('-1'), load('"4"'), load('999')]).toEqual([undefined, undefined, undefined])
  expect(load('0')).toBe(0)
})

test('uses 5-minute exposures until another length is saved', () => {
  expect(subSecOf(empty)).toBe(300)
  expect(subSecOf({ ...empty, subSec: 120 })).toBe(120)
  expect(subSecOf({ ...empty, subSec: 0 })).toBe(300)
})

test('keeps a chosen angle for each scope and target', () => {
  const chosen = withAngle(withAngle(settings, 'f4', 'm76', 40), 'f10', 'm76', 110)
  expect(angleOf(chosen, 'f4', 'm76')).toBe(40)
  expect(angleOf(chosen, 'f10', 'm76')).toBe(110)
  expect(angleOf(chosen, 'f4', 'm31')).toBeUndefined()
})

test('forgets a chosen angle, leaving no empty list behind', () => {
  const chosen = withAngle(settings, 'f4', 'm76', 40)
  expect(withAngle(chosen, 'f4', 'm76', null)).toEqual(settings)
})

test('ignores a saved angle that is not a number', () => {
  const damaged = /** @type {import('./settings.js').Settings} */ (/** @type {unknown} */ ({ ...settings, angles: { 'f4:m76': 'north' } }))
  expect(angleOf(damaged, 'f4', 'm76')).toBeUndefined()
})

test('keeps a goal for a target, and drops the field with the last one', () => {
  const base = toSettings(null)
  const one = withGoal(base, 'm76', 10)
  expect(one.goals).toEqual({ m76: 10 })
  expect(withGoal(one, 'm31', 4.5).goals).toEqual({ m76: 10, m31: 4.5 })
  expect(withGoal(one, 'm76', null)).toEqual(base)
  expect(withGoal(one, 'm76', 0)).toEqual(base)
})

test('a goal is a number of hours above nothing', () => {
  expect([1, 0.5, 1000].every(isGoal)).toBe(true)
  expect([0, -1, NaN, Infinity, 1001, '4'].some(isGoal)).toBe(false)
})

test('a measured time can go back to its guess, and be used again', () => {
  const one = withGuess(toSettings({}), 'setupMin', true)
  expect(guessesOf(one)).toEqual(['setupMin'])
  expect(guessesOf(withGuess(withGuess(one, 'gapSec', true), 'setupMin', true))).toEqual(['gapSec', 'setupMin'])
  expect(withGuess(one, 'setupMin', false)).toEqual(toSettings({}))
})

test('loads saved goals', () => {
  const saved = JSON.stringify({ goals: { m76: 12 } })
  expect(loadSettings({ getItem: () => saved, setItem: () => {} }).goals).toEqual({ m76: 12 })
})
