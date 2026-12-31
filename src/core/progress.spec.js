import { expect, test } from 'vitest'
import { FILTERS } from '../data/gear.js'
import { TARGETS } from '../data/targets.js'
import {
  NIGHTS_KEPT,
  collectedHours,
  frameFrom,
  hoursByFilter,
  hoursText,
  loadProgress,
  matchFilter,
  matchTarget,
  parseProgress,
  progressByTarget,
  readHeader,
  saveProgress,
  totalHours,
} from './progress.js'

/** Made-up header cards, padded to 80 characters and a 2880-byte block, as a camera writes them. */
const header = (/** @type {Record<string, string | number | boolean>} */ cards) => {
  /** @type {[string, string | number | boolean][]} */
  const entries = Object.entries({ SIMPLE: true, ...cards })
  const lines = entries.map(([key, value]) => {
    const written =
      typeof value === 'string' ? `'${value.replace(/'/g, "''")}'` : typeof value === 'boolean' ? 'T' : String(value)
    return `${key.padEnd(8)}= ${written.padStart(20)} / a comment`.padEnd(80)
  })
  return [...lines, 'END'.padEnd(80)].join('').padEnd(2880)
}

const light = {
  IMAGETYP: 'Light',
  OBJECT: 'M 76',
  FILTER: 'L-eXtreme',
  EXPTIME: '300',
  'DATE-OBS': '2027-01-09T02:00:00.000000',
  INSTRUME: 'Made-up camera',
}

/** @returns {import('./progress.js').Frame} */
const frame = (/** @type {Partial<import('./progress.js').Frame>} */ changes = {}) => ({
  path: 'a.fit',
  size: 100,
  object: 'M 76',
  filter: 'L-eXtreme',
  seconds: 300,
  start: '2027-01-09T02:00:00.000Z',
  camera: 'Made-up camera',
  ...changes,
})

const options = { targets: TARGETS, filters: FILTERS, made: new Date('2027-01-10T12:00:00Z'), timeZone: 'America/Chicago' }

test('reads the cards it needs and never the site', () => {
  const read = readHeader(header({ ...light, EXPTIME: 300, SITELAT: 12.3456, SITELONG: -65.4321, OBJCTRA: '01 42 19' }))
  expect(read).toEqual({
    IMAGETYP: 'Light',
    OBJECT: 'M 76',
    FILTER: 'L-eXtreme',
    EXPTIME: '300',
    'DATE-OBS': '2027-01-09T02:00:00.000000',
    INSTRUME: 'Made-up camera',
  })
})

test('reads a quote and a slash inside a text value', () => {
  expect(readHeader(header({ OBJECT: "Barnard's Loop 1/2" }))?.OBJECT).toBe("Barnard's Loop 1/2")
})

test('says a header without END, or that is not FITS, can’t be read', () => {
  expect(readHeader(header(light).slice(0, 160))).toBeNull()
  expect(readHeader('not a FITS file'.padEnd(2880))).toBeNull()
})

test('takes a light frame, with its start in universal time', () => {
  expect(frameFrom(light, 'a.fit', 100)).toEqual({ frame: frame(), skip: null })
})

test('takes EXPOSURE where there is no EXPTIME, and does without a filter, object or start', () => {
  const { frame: read } = frameFrom({ EXPOSURE: '120.0' }, 'a.fit', 100)
  expect(read).toEqual(frame({ object: '', filter: '', seconds: 120, start: null, camera: '' }))
})

test.each([
  [{ ...light, IMAGETYP: 'Dark' }, 'a.fit', 'dark, flat or bias'],
  [{ ...light, IMAGETYP: 'Flat' }, 'a.fit', 'dark, flat or bias'],
  [{ ...light, IMAGETYP: 'Bias Frame' }, 'a.fit', 'dark, flat or bias'],
  [{ EXPTIME: '2' }, 'Flat_2.0s_0001.fit', 'dark, flat or bias'],
  [{ ...light, IMAGETYP: 'Master Light' }, 'a.fit', 'stacked'],
  [{ ...light, STACKCNT: '20' }, 'a.fit', 'stacked'],
  [light, 'x/Stack_20frames_M 76.fit', 'stacked'],
  [light, 'x/Preview_M 76_10.0s.fit', 'preview'],
  [{ ...light, EXPTIME: 0 }, 'a.fit', 'no exposure time'],
  [{ OBJECT: 'M 76' }, 'a.fit', 'no exposure time'],
])('skips %o in %s', (cards, path, skip) => {
  const read = Object.fromEntries(Object.entries(cards).map(([key, value]) => [key, String(value)]))
  expect(frameFrom(read, path, 100)).toEqual({ frame: null, skip })
})

test('"M 76", "m76" and "NGC650" are one target', () => {
  for (const name of ['M 76', 'm76', 'NGC650', 'little dumbbell-nebula']) {
    expect(matchTarget(name, TARGETS)?.id, name).toBe('m76')
  }
})

test('"M8" doesn’t match "M81", and a blank name matches nothing', () => {
  expect(matchTarget('M8', TARGETS)?.id).toBe('m8')
  expect(matchTarget('M81', TARGETS)?.id).toBe('m81')
  expect(matchTarget('M 7999', TARGETS)).toBeNull()
  expect(matchTarget(' - ', TARGETS)).toBeNull()
})

test('knows a filter by its name, with or without the maker', () => {
  for (const [name, id] of [
    ['L-eXtreme', 'l-extreme'],
    ['Optolong L-Pro', 'l-pro'],
    ['lpro', 'l-pro'],
    ['ALP-T 5 nm SII & Hb', 'antlia-hb-sii'],
    ['ColourMagic D2', 'askar-d2'],
  ]) {
    expect(matchFilter(/** @type {string} */ (name), FILTERS), name).toBe(id)
  }
  expect(matchFilter('Ha', FILTERS)).toBeNull()
})

test('totals hours by target and filter', () => {
  const { progress } = totalHours(
    [
      frame(),
      frame({ object: 'ngc650', start: '2027-01-09T02:05:00.000Z', seconds: 600 }),
      frame({ filter: 'L-Pro', start: '2027-01-09T02:20:00.000Z', seconds: 1800 }),
    ],
    options,
  )
  expect(progress.targets).toEqual({ m76: { 'l-extreme': 0.25, 'l-pro': 0.5 } })
  expect(progress.made).toBe('2027-01-10T12:00:00.000Z')
})

test('reports an unknown name with its time, not dropping it', () => {
  const { progress, unmatched, strangeFilters } = totalHours(
    [frame({ object: 'My comet', filter: 'Ha' }), frame({ filter: 'Ha', start: '2027-01-09T03:00:00.000Z' })],
    options,
  )
  expect(unmatched).toEqual([{ name: 'My comet', frames: 1, hours: 300 / 3600 }])
  expect(strangeFilters).toEqual(['Ha'])
  expect(progress.targets).toEqual({ m76: { Ha: 300 / 3600 } })
  expect(progress.nights[0]?.frames).toHaveLength(2)
})

test('counts a frame with no filter, and lists one with no object', () => {
  const { progress, noObject } = totalHours(
    [frame({ filter: '' }), frame({ path: 'b.fit', object: '', start: '2027-01-09T03:00:00.000Z' })],
    options,
  )
  expect(progress.targets).toEqual({ m76: { none: 300 / 3600 } })
  expect(noObject).toEqual(['b.fit'])
})

test('counts a repeated file once, keeping the copy that names a target', () => {
  const { progress, repeats } = totalHours(
    [
      frame({ path: 'a.fit', object: '' }),
      frame({ path: 'copy/a.fit' }),
      frame({ path: 'other.fit', start: null }),
      frame({ path: 'copy/other.fit', start: null }),
    ],
    options,
  )
  expect(progress.targets).toEqual({ m76: { 'l-extreme': 600 / 3600 } })
  expect(repeats.toSorted()).toEqual(['a.fit', 'copy/other.fit'])
})

test('two cameras shooting at once are two frames', () => {
  const { progress } = totalHours([frame(), frame({ camera: 'Another camera' })], options)
  expect(progress.targets.m76?.['l-extreme']).toBe(600 / 3600)
})

test('keeps a night across midnight together, under its evening, in time order', () => {
  const { progress } = totalHours(
    [
      // 1:30 AM and 11:50 PM in Chicago, 11:59 AM, long after sunrise, then the next evening.
      frame({ start: '2027-01-09T07:30:00.000Z' }),
      frame({ start: '2027-01-09T05:50:00.000Z' }),
      frame({ start: '2027-01-09T17:59:00.000Z' }),
      frame({ start: '2027-01-10T01:00:00.000Z' }),
    ],
    options,
  )
  expect(progress.nights).toEqual([
    {
      date: '2027-01-08',
      frames: [
        { start: '2027-01-09T05:50:00.000Z', seconds: 300, target: 'm76', filter: 'l-extreme' },
        { start: '2027-01-09T07:30:00.000Z', seconds: 300, target: 'm76', filter: 'l-extreme' },
        { start: '2027-01-09T17:59:00.000Z', seconds: 300, target: 'm76', filter: 'l-extreme' },
      ],
    },
    { date: '2027-01-09', frames: [{ start: '2027-01-10T01:00:00.000Z', seconds: 300, target: 'm76', filter: 'l-extreme' }] },
  ])
})

test('reads back the file it makes', () => {
  const { progress } = totalHours([frame()], options)
  const { progress: read, error } = parseProgress(JSON.stringify(progress))
  expect(error).toBeNull()
  expect(read).toEqual({ made: progress.made, targets: progress.targets, nights: progress.nights })
  expect(read?.nights[0]?.frames).toHaveLength(1)
})

test('keeps only the latest nights, to save room', () => {
  const nights = Array.from({ length: 40 }, (_, i) => ({ date: new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10), frames: [] }))
  const { progress } = parseProgress(JSON.stringify({ ...good, nights: nights.toReversed() }))
  expect(progress?.nights).toEqual(nights.slice(-NIGHTS_KEPT))
})

const good = { app: 'zenithqueue-progress', format: 1, made: '2027-01-10T12:00:00.000Z', targets: {} }

test.each([
  ['nonsense', 'isn’t a ZenithQueue hours file'],
  [JSON.stringify({ app: 'zenithqueue', format: 2 }), 'isn’t a ZenithQueue hours file'],
  [JSON.stringify({ ...good, format: 2 }), 'newer version'],
  [JSON.stringify({ ...good, made: 'soon' }), 'damaged'],
  [JSON.stringify({ ...good, targets: { m76: { 'l-pro': -1 } } }), 'damaged'],
  [JSON.stringify({ ...good, targets: { m76: 4 } }), 'damaged'],
  [JSON.stringify({ ...good, nights: [{ date: '2027-01-08', frames: [{ start: 'late' }] }] }), 'damaged'],
])('refuses %s', (text, why) => {
  const { progress, error } = parseProgress(text)
  expect(progress).toBeNull()
  expect(error).toContain(why)
})

/** A wheel with a filter the script doesn't know. */
const ownWheel = [...FILTERS, { id: 'filter-1', name: 'Baader Ha', passes: [] }]

test('names hours listed under a header name after your filter of that name', () => {
  const { progress } = totalHours([frame({ filter: 'HA' })], options)
  expect(hoursByFilter(progress.targets.m76 ?? {}, ownWheel, FILTERS)).toEqual([
    { key: 'filter-1', name: 'Baader Ha', hours: 300 / 3600 },
  ])
})

test('adds together the hours that turn out to be one filter', () => {
  expect(hoursByFilter({ 'filter-1': 1, Ha: 2, 'baader-ha': 0.5, 'l-pro': 4 }, ownWheel, FILTERS)).toEqual([
    { key: 'filter-1', name: 'Baader Ha', hours: 3.5 },
    { key: 'l-pro', name: 'Optolong L-Pro', hours: 4 },
  ])
})

test('keeps the name in the header, or the example’s, where no filter in the wheel fits', () => {
  expect(hoursByFilter({ OIII: 1, 'l-pro': 2 }, [], FILTERS)).toEqual([
    { key: 'OIII', name: 'OIII', hours: 1 },
    { key: 'l-pro', name: 'Optolong L-Pro', hours: 2 },
  ])
})

test('never takes frames with no filter for one named “None”', () => {
  const wheel = [{ id: 'filter-1', name: 'None', passes: [] }]
  expect(hoursByFilter({ none: 1 }, wheel, FILTERS)).toEqual([{ key: 'none', name: 'No filter named', hours: 1 }])
})

test('adds up a target’s filters, and puts its goal beside them', () => {
  const imported = { made: good.made, targets: { m76: { 'l-pro': 0.1, 'l-extreme': 0.2 } }, nights: [] }
  expect(collectedHours(imported, 'm76')).toBe(0.3)
  expect(collectedHours(null, 'm76')).toBe(0)
  expect(progressByTarget(imported, { m76: 10, m31: 4 })).toEqual({
    m76: { hours: 0.3, goalHours: 10 },
    m31: { hours: 0, goalHours: 4 },
  })
  expect(progressByTarget(imported)).toEqual({ m76: { hours: 0.3 } })
})

test('rounds hours down, so a goal never looks met before it is', () => {
  expect(hoursText(0)).toBe('0')
  expect(hoursText(0.05)).toBe('under 0.1')
  expect(hoursText(3)).toBe('3')
  expect(hoursText(9.97)).toBe('9.9')
  expect(hoursText(4.5)).toBe('4.5')
})

test('keeps the imported hours, and reads nothing from a broken store', () => {
  const saved = new Map()
  const store = {
    getItem: (/** @type {string} */ key) => saved.get(key) ?? null,
    setItem: (/** @type {string} */ key, /** @type {string} */ value) => void saved.set(key, value),
  }
  expect(loadProgress(store)).toBeNull()
  const frames = [{ start: '2027-01-09T02:00:00.000Z', seconds: 300, target: null, filter: 'l-pro' }]
  const imported = { made: good.made, targets: { m76: { 'l-pro': 2 } }, nights: [{ date: '2027-01-08', frames }] }
  saveProgress(store, imported)
  expect(loadProgress(store)).toEqual(imported)
  // Hours saved before the nights were kept.
  const older = JSON.stringify({ made: good.made, targets: imported.targets })
  expect(loadProgress({ ...store, getItem: () => older })).toEqual({ ...imported, nights: [] })
  expect(loadProgress({ ...store, getItem: () => '{' })).toBeNull()
})
