import { describe, expect, test } from 'vitest'
import {
  addMask,
  choiceFor,
  findMask,
  loadAgentAccess,
  loadChoices,
  loadSettings,
  maskInUse,
  removeMask,
  renameMask,
  checkedMask,
  replaceMask,
  saveAgentAccess,
  saveChoices,
  subSecOf,
  saveSettings,
  toSettings,
  unusedName,
  withChoice,
  forecastToAsk,
  restoredForecast,
  withCloudForecast,
  withSeeingForecast,
  angleOf,
  withAngle,
  isGoal,
  withGoal,
  guessesOf,
  withGuess,
  gearOf,
  movedFilter,
  exampleGear,
  hasGear,
  withExampleGear,
  withGear,
  withFilter,
  withoutFilter,
  withoutRig,
  withRig,
} from './settings.js'
import { FILTERS, RIGS } from '../data/gear.js'

/** @param {Record<string, string>} [items] */
const memoryStore = (items = {}) => ({
  getItem: (/** @type {string} */ key) => items[key] ?? null,
  setItem: (/** @type {string} */ key, /** @type {string} */ value) => void (items[key] = value),
})
const settings = {
  site: { name: 'Test', lat: 1, lon: 2, elevM: 3, tz: 'UTC' },
  horizons: [{ id: 'mask-1', name: 'Trees', points: [{ az: 0, alt: 10 }] }],
  horizonId: 'mask-1',
  rigs: [],
  filters: [],
}
const empty = { site: null, horizons: [], horizonId: null, rigs: [], filters: [] }

test('settings survive a save and load', () => {
  const store = memoryStore()
  saveSettings(store, settings)
  expect(loadSettings(store)).toEqual(settings)
})
test('agent access is off until a plain yes is saved, and then survives (D-49)', () => {
  for (const said of [undefined, 'true', 'off', '']) {
    expect(loadAgentAccess(memoryStore(said === undefined ? {} : { 'zenithqueue.agent': said }))).toBe(false)
  }
  const store = memoryStore()
  saveAgentAccess(store, true)
  expect(loadAgentAccess(store)).toBe(true)
  saveAgentAccess(store, false)
  expect(loadAgentAccess(store)).toBe(false)
  const refuses = { getItem: () => { throw new Error('SecurityError') }, setItem: () => {} }
  expect(loadAgentAccess(refuses)).toBe(false)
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
    ...exampleGear(),
  })
  expect(upgraded).not.toHaveProperty('horizon')
  expect(toSettings(upgraded)).toEqual(upgraded)
})

test('an older tree line with no name is still kept', () => {
  expect(maskInUse(toSettings({ horizon: { points: summer } }))).toMatchObject({ name: 'Tree line', points: summer })
})

test('older settings with no tree line have no masks', () => {
  expect(toSettings({ site: settings.site, horizon: null })).toEqual({ ...empty, ...exampleGear(), site: settings.site })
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
  expect(toSettings({ rigs: [], filters: [], ...saved })).toEqual(empty)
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

test('a mask traced by compass says so through a save, a load and an edit, and others gain nothing', () => {
  const points = [{ az: 5, alt: 20 }]
  const traced = addMask(settings, 'Traced tree line', points, { compassNorth: true })
  const store = memoryStore()
  saveSettings(store, traced)
  expect(loadSettings(store)).toEqual(traced)
  expect(maskInUse(replaceMask(traced, 'mask-2', [{ az: 5, alt: 30 }]))).toHaveProperty('compassNorth', true)
  expect(traced.horizons[0]).not.toHaveProperty('compassNorth')
  expect(maskInUse(addMask(settings, 'Checked', points))).not.toHaveProperty('compassNorth')
  const odd = toSettings({ ...settings, horizons: [{ ...settings.horizons[0], compassNorth: 'yes' }] })
  expect(odd.horizons[0]).not.toHaveProperty('compassNorth')
})
describe('checking a mask’s north later', () => {
  const line = [{ az: 357, alt: 10 }]
  const two = addMask(addMask(toSettings({}), 'Summer', line, { compassNorth: true }), 'Winter', line, {
    compassNorth: true,
  })
  const [summer, winter] = two.horizons

  test('replaces the points and drops the mark, keeping the name, id and other masks', () => {
    const checked = checkedMask(two, summer?.id ?? '', [{ az: 2, alt: 11 }])
    expect(checked.horizons).toEqual([{ id: summer?.id, name: 'Summer', points: [{ az: 2, alt: 11 }] }, winter])
    expect(checked.horizonId).toBe(summer?.id)
    expect(two.horizons[0]).toHaveProperty('compassNorth', true)
  })
  test('does nothing for a mask that has gone', () => {
    expect(checkedMask(two, 'mask-9', line)).toBe(two)
  })
  test('keeps fields this version doesn’t know', () => {
    const odd = { ...two, horizons: [{ ...summer, note: 'kept' }] }
    expect(checkedMask(/** @type {typeof two} */ (odd), summer?.id ?? '', line).horizons[0]).toHaveProperty('note', 'kept')
  })
  test('the mark comes back with a backup made before the check', () => {
    const before = JSON.stringify(two)
    const restored = toSettings(JSON.parse(before))
    expect(restored.horizons[0]).toHaveProperty('compassNorth', true)
  })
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
  // Every night of a run can have its own.
  for (let day = 10; day < 24; day++) choices = withChoice(choices, `2027-02-${day}`, { dropC: day })
  expect(choiceFor(choices, '2027-01-08')).toEqual(choice)
  expect(choiceFor(choices, '2027-02-10').dropC).toBe(10)
  for (let day = 10; day < 31; day++) choices = withChoice(choices, `2027-03-${day}`, choice)
  expect(choices).toHaveLength(30)
  expect(choiceFor(choices, '2027-03-30')).toEqual(choice)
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
  // Emptied, it is as if none was ever typed, which leaves it to the forecast.
  const emptied = withChoice(marked, '2027-01-08', { dropC: undefined })
  expect(choiceFor(emptied, '2027-01-08')).toEqual(choice)
  expect(emptied[0]).not.toHaveProperty('dropC')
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

describe('scopes and filters', () => {
  /** What a version before this one saved. */
  const older = { site: null, horizons: [], horizonId: null, subSec: 180 }
  const spec = () => {
    const { id: _, filters: __, ...rest } = /** @type {import('./gear.js').Rig} */ (RIGS[0])
    return { ...rest, name: 'Made-up refractor', focalMm: 500 }
  }

  /** What a version that never saved unedited gear kept for someone with a site. */
  const beforeGear = {
    site: { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' },
    horizons: [{ id: 'mask-1', name: 'Made-up trees', points: [{ az: 0, alt: 10 }] }],
    horizonId: 'mask-1',
    angles: { 'f4:m76': 40 },
    goals: { m76: 12 },
    guesses: ['setupMin'],
  }

  test('there is no gear when nothing is saved', () => {
    expect(gearOf(loadSettings(memoryStore()))).toEqual({ rigs: [], filters: [] })
    expect(hasGear(loadSettings(memoryStore()))).toBe(false)
  })

  test('settings saved before gear always was keep everything, with the example gear they planned with', () => {
    const store = memoryStore({ 'zenithqueue.settings': JSON.stringify(beforeGear) })
    const settings = loadSettings(store)
    expect(settings).toEqual({ ...beforeGear, ...exampleGear() })
    expect(gearOf(settings)).toEqual({ rigs: RIGS, filters: FILTERS })
    // Still so once the new version has saved them.
    saveSettings(store, settings)
    expect(loadSettings(store)).toEqual(settings)
  })

  test('only the list that an older version left out is filled in', () => {
    const [rig] = exampleGear().rigs
    const rigs = [{ .../** @type {import('./gear.js').StoredRig} */ (rig), id: 'rig-1', name: 'Mine' }]
    expect(toSettings({ ...beforeGear, rigs })).toMatchObject({ rigs, filters: FILTERS })
    const filters = [{ id: 'filter-1', name: 'Mine', passes: ['ha'] }]
    expect(toSettings({ ...beforeGear, filters })).toMatchObject({ rigs: exampleGear().rigs, filters })
    // An emptied wheel was saved as an empty list.
    expect(toSettings({ ...beforeGear, filters: [] })).toMatchObject({ rigs: exampleGear().rigs, filters: [] })
  })

  test('empty lists stay empty after a save and load', () => {
    const store = memoryStore()
    saveSettings(store, { ...toSettings(null), site: beforeGear.site })
    expect(loadSettings(store)).toMatchObject({ site: beforeGear.site, rigs: [], filters: [] })
  })

  test('the first scope and filter of your own join nothing', () => {
    const settings = withFilter(withRig(toSettings(null), spec(), null), { name: 'Mine', passes: ['ha'] }, null)
    expect(settings.rigs.map(({ name }) => name)).toEqual(['Made-up refractor'])
    expect(settings.filters.map(({ name }) => name)).toEqual(['Mine'])
    expect(hasGear(settings)).toBe(true)
  })

  test('loading gear changes nothing but the two lists', () => {
    const mine = withFilter(withRig(toSettings(beforeGear), spec(), null), { name: 'x', passes: [] }, null)
    const gear = { rigs: exampleGear().rigs.slice(1), filters: FILTERS.slice(0, 2) }
    expect(withGear(mine, gear)).toEqual({ ...beforeGear, ...gear })
  })

  test('adds a scope with an id of its own and the whole wheel', () => {
    const settings = withRig(toSettings(older), spec(), null)
    const { rigs } = gearOf(settings)
    expect(rigs.map((rig) => rig.name)).toEqual(['EdgeHD 8', 'FLT 91 + 0.8x', 'Made-up refractor'])
    const id = rigs[2]?.id ?? ''
    expect(id).toMatch(/^rig-[a-z0-9]+$/)
    expect(rigs[2]?.filters).toEqual(FILTERS.map((f) => f.id))
  })

  test('renaming keeps the id, which previews and saved angles are keyed by', () => {
    const settings = withRig(toSettings(older), spec(), 'f10')
    expect(gearOf(settings).rigs.map(({ id, name }) => [id, name])).toEqual([
      ['f10', 'Made-up refractor'],
      ['f4', 'FLT 91 + 0.8x'],
    ])
    const renamed = withFilter(settings, { name: 'Mine', passes: ['ha', 'oiii'] }, 'l-extreme')
    // What to search for named the old filter, so it goes with the old name.
    expect(gearOf(renamed).filters[2]).toEqual({ id: 'l-extreme', name: 'Mine', passes: ['ha', 'oiii'] })
    expect(gearOf(withFilter(settings, { name: 'Optolong L-eXtreme', passes: ['ha'] }, 'l-extreme')).filters[2]?.search).toBe(
      'L-eXtreme',
    )
  })

  test('replaces the example gear completely', () => {
    let settings = withRig(toSettings(older), spec(), null)
    settings = withoutRig(withoutRig(settings, 'f10'), 'f4')
    settings = withFilter(settings, { name: 'Clear', passes: ['broadband'] }, null)
    for (const { id } of FILTERS) settings = withoutFilter(settings, id)
    const { rigs, filters } = gearOf(settings)
    expect(rigs.map((rig) => rig.name)).toEqual(['Made-up refractor'])
    expect(filters.map((filter) => filter.name)).toEqual(['Clear'])
    expect(rigs[0]?.filters).toEqual([filters[0]?.id])
  })

  test('keeps the last scope', () => {
    const one = withoutRig(toSettings(older), 'f10')
    expect(() => withoutRig(one, 'f4')).toThrow('last scope')
  })

  test('moves a filter one place, and no further than the ends', () => {
    const ids = (/** @type {import('./settings.js').Settings} */ settings) => gearOf(settings).filters.map((f) => f.id)
    const settings = toSettings(older)
    expect(ids(movedFilter(settings, 'l-pro', -1))).toEqual(['l-pro', 'dark', 'l-extreme', 'antlia-hb-sii', 'askar-d2'])
    expect(ids(movedFilter(settings, 'l-pro', 1))).toEqual(['dark', 'l-extreme', 'l-pro', 'antlia-hb-sii', 'askar-d2'])
    expect(ids(movedFilter(settings, 'dark', -1))).toEqual(ids(settings))
    expect(ids(movedFilter(settings, 'askar-d2', 1))).toEqual(ids(settings))
  })

  test('loading the example gear writes both lists out and changes nothing else', () => {
    const settings = withFilter(withRig(toSettings(older), spec(), null), { name: 'x', passes: [] }, null)
    expect(withExampleGear(settings)).toEqual({ ...older, ...exampleGear() })
    expect(gearOf(withExampleGear(toSettings(null)))).toEqual({ rigs: RIGS, filters: FILTERS })
  })

  test('saved gear survives a reload, with an emptied wheel left empty', () => {
    const store = memoryStore()
    let settings = withRig(toSettings(older), spec(), null)
    for (const { id } of FILTERS) settings = withoutFilter(settings, id)
    saveSettings(store, settings)
    expect(loadSettings(store)).toEqual(settings)
    expect(gearOf(loadSettings(store)).filters).toEqual([])
  })

  test('drops damaged gear, and falls back to the examples when none is usable', () => {
    const [f10] = gearOf(toSettings(older)).rigs
    const settings = toSettings({ ...older, rigs: [f10, f10, { id: 'bad' }], filters: [{ id: 'bad' }] })
    expect(settings.rigs.map((rig) => rig.id)).toEqual(['f10'])
    expect(settings.filters).toEqual(FILTERS)
    expect(toSettings({ ...older, rigs: [{ id: 'bad' }], filters: 'all' })).toEqual({ ...older, ...exampleGear() })
  })
})

test('the cloud forecast is off unless it was turned on, and leaves nothing behind when turned off', () => {
  const off = toSettings(null)
  expect(off).not.toHaveProperty('cloudForecast')
  const on = withCloudForecast(off, true)
  expect(toSettings(on).cloudForecast).toBe(true)
  expect(withCloudForecast(on, false)).toEqual(off)
  // One from before Canada’s weather service was named says nothing about it, and saying it again doesn’t.
  const before = toSettings({ ...off, cloudForecast: true })
  expect(before).not.toHaveProperty('seeingForecast')
  expect(withCloudForecast(before, true)).toEqual(before)
  expect(withCloudForecast(before, false)).toEqual(off)
  for (const odd of ['true', 1, {}, false, null]) expect(toSettings({ cloudForecast: odd })).not.toHaveProperty('cloudForecast')
})

describe('the seeing forecast', () => {
  const off = toSettings(null)

  test('is agreed to with the rest, since the choice names both services', () => {
    expect(withCloudForecast(off, true)).toMatchObject({ cloudForecast: true, seeingForecast: true })
  })
  test('refused, stays refused with the forecast off and on again, and can be agreed to later', () => {
    const refused = withSeeingForecast(toSettings({ ...off, cloudForecast: true }), false)
    expect(refused).toMatchObject({ cloudForecast: true, seeingForecast: false })
    const away = withCloudForecast(refused, false)
    expect(toSettings(away)).toEqual({ ...off, seeingForecast: false })
    expect(withCloudForecast(away, true)).toMatchObject({ cloudForecast: true, seeingForecast: false })
    expect(withSeeingForecast(refused, true)).toMatchObject({ cloudForecast: true, seeingForecast: true })
  })
  test('is never on by itself, or by anything but a plain yes', () => {
    expect(withSeeingForecast(off, true)).toEqual(off)
    expect(toSettings({ ...off, seeingForecast: true })).toEqual(off)
    for (const odd of ['true', 1, {}, null]) {
      expect(toSettings({ cloudForecast: true, seeingForecast: odd })).not.toHaveProperty('seeingForecast')
    }
  })

  /** Yes, no, or never asked. */
  const choice = (/** @type {boolean} */ cloudForecast, /** @type {boolean | undefined} */ seeingForecast) => ({
    ...(cloudForecast && { cloudForecast }),
    ...(seeingForecast !== undefined && { seeingForecast }),
  })
  const [yes, no, never] = [true, false, undefined]
  test.each([
    // What the file has, what this device has, what is asked, then what a no and a yes to that leave.
    ['old file, nothing here', choice(yes, never), choice(no, never), 'both', choice(no, never), choice(yes, yes)],
    ['new file, nothing here', choice(yes, yes), choice(no, never), 'both', choice(no, never), choice(yes, yes)],
    ['file that refused, nothing here', choice(yes, no), choice(no, never), 'cloud', choice(no, no), choice(yes, no)],
    ['old file, refused here', choice(yes, never), choice(no, no), 'cloud', choice(no, no), choice(yes, no)],
    ['new file, refused here', choice(yes, yes), choice(no, no), 'both', choice(no, no), choice(yes, yes)],
    ['old file, cloud here', choice(yes, never), choice(yes, never), null, choice(yes, never), choice(yes, never)],
    ['new file, cloud here', choice(yes, yes), choice(yes, never), 'seeing', choice(yes, never), choice(yes, yes)],
    ['new file, cloud here and seeing refused', choice(yes, yes), choice(yes, no), 'seeing', choice(yes, no), choice(yes, yes)],
    ['old file, both here', choice(yes, never), choice(yes, yes), null, choice(yes, yes), choice(yes, yes)],
    ['new file, both here', choice(yes, yes), choice(yes, yes), null, choice(yes, yes), choice(yes, yes)],
    ['file that refused, both here', choice(yes, no), choice(yes, yes), null, choice(yes, no), choice(yes, no)],
    ['file with it off, both here', choice(no, never), choice(yes, yes), null, choice(no, never), choice(no, never)],
    ['file with it off, refused here', choice(no, never), choice(no, no), null, choice(no, no), choice(no, no)],
  ])('restoring an %s', (_, file, device, asked, declined, agreed) => {
    expect(forecastToAsk(file, device)).toBe(asked)
    expect(restoredForecast({ ...off, ...file }, device, false)).toEqual({ ...off, ...declined })
    expect(restoredForecast({ ...off, ...file }, device, true)).toEqual({ ...off, ...agreed })
  })
})
