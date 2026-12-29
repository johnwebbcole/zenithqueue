import { describe, expect, it, test } from 'vitest'
import { FILTERS } from '../data/gear.js'
import { NO_FILTERS, availableMinutes, describeFilters, filterTargets, findByName, hourChoices } from './gallery.js'

/** @type {Record<string, string[]>} */
const NAMES = {
  neb: ['Elephant’s Trunk Nebula', 'IC 1396'],
  galaxy: ['Andromeda Galaxy', 'M31', 'NGC 224'],
  unknown: ['Sh2-101'],
}

/** Made-up rows with only what filtering reads. */
const row = (
  /** @type {string} */ id,
  /** @type {string} */ type,
  /** @type {string} */ filterId,
  /** @type {number[]} */ ...stretches
) =>
  /** @type {import('./tonight.js').ClearTarget} */ (
    /** @type {unknown} */ ({
      target: { id, type, names: NAMES[id] ?? [id] },
      filter: { id: filterId },
      windows: stretches.map((minutes) => ({ minutes })),
    })
  )

const rows = [
  row('neb', 'emission', 'l-extreme', 300),
  row('galaxy', 'galaxy', 'l-pro', 130),
  // No pack knows this one, so it has no previews.
  row('unknown', 'planetary', 'l-extreme', 100, 95, 40),
]
const ids = (/** @type {Partial<import('./gallery.js').GalleryFilters>} */ chosen) =>
  filterTargets(rows, { ...NO_FILTERS, ...chosen }).map((r) => r.target.id)

describe('availableMinutes', () => {
  it('adds the stretches long enough to use, and no others', () => {
    expect(rows.map(availableMinutes)).toEqual([300, 130, 195])
  })
})

describe('filterTargets', () => {
  it('keeps everything, in order, when nothing is chosen', () => {
    expect(ids({})).toEqual(['neb', 'galaxy', 'unknown'])
  })
  it('keeps the targets a filter suits best', () => {
    expect(ids({ filterId: 'l-extreme' })).toEqual(['neb', 'unknown'])
  })
  it('keeps the targets with at least the hours asked for', () => {
    expect(ids({ minHours: 3 })).toEqual(['neb', 'unknown'])
    expect(ids({ minHours: 5 })).toEqual(['neb'])
  })
  it('keeps one type', () => {
    expect(ids({ type: 'galaxy' })).toEqual(['galaxy'])
  })
  it('applies two filters together', () => {
    expect(ids({ filterId: 'l-extreme', minHours: 4 })).toEqual(['neb'])
  })
  it('keeps the targets with part of a name, ignoring case', () => {
    expect(ids({ name: 'androm' })).toEqual(['galaxy'])
    expect(ids({ name: 'NEBULA' })).toEqual(['neb'])
  })
  it('finds a catalog number, with or without its space', () => {
    expect(ids({ name: 'm31' })).toEqual(['galaxy'])
    expect(ids({ name: 'M 31' })).toEqual(['galaxy'])
    expect(ids({ name: 'NGC224' })).toEqual(['galaxy'])
    expect(ids({ name: 'ic 1396' })).toEqual(['neb'])
  })
  it('ignores hyphens and either kind of apostrophe', () => {
    expect(ids({ name: 'sh2 101' })).toEqual(['unknown'])
    expect(ids({ name: "elephant's" })).toEqual(['neb'])
    expect(ids({ name: 'elephants trunk' })).toEqual(['neb'])
  })
  it('keeps everything when the search has no letters or numbers', () => {
    expect(ids({ name: '  ' })).toEqual(['neb', 'galaxy', 'unknown'])
  })
  it('searches within the other filters', () => {
    expect(ids({ name: 'm31', type: 'emission' })).toEqual([])
  })
  it('matches no name', () => {
    expect(ids({ name: 'm32' })).toEqual([])
  })
  it('can match nothing', () => {
    expect(ids({ type: 'galaxy', filterId: 'l-extreme' })).toEqual([])
  })
})

describe('findByName', () => {
  const items = [{ names: ['M101'] }, { names: ['M13'] }, { names: ['Crab Nebula', 'M1'] }, { names: ['M10'] }]
  const found = (/** @type {string} */ query) => findByName(items, (item) => item.names, query).map((i) => i.names[0])

  it('puts a whole name before longer ones that contain it, and keeps the order otherwise', () => {
    expect(found('M1')).toEqual(['Crab Nebula', 'M101', 'M13', 'M10'])
  })
  it('keeps everything, in order, for an empty search', () => {
    expect(found('')).toEqual(['M101', 'M13', 'Crab Nebula', 'M10'])
  })
})

describe('describeFilters', () => {
  it('names each filter chosen', () => {
    expect(describeFilters({ name: '', filterId: 'l-pro', minHours: 4, type: 'galaxy' }, FILTERS)).toEqual([
      'Optolong L-Pro',
      '4 hours or more',
      'Galaxy',
    ])
    expect(describeFilters({ ...NO_FILTERS, name: ' m31 ', type: 'galaxy' }, FILTERS)).toEqual(['“m31”', 'Galaxy'])
    expect(describeFilters(NO_FILTERS, FILTERS)).toEqual([])
  })
})

test('narrows to the targets not shot yet, counting a goal with no hours as not shot', () => {
  const [first, second, ...others] = rows
  if (!first || !second) throw new Error('two rows are needed')
  const shot = { ...first, progress: { hours: 2 } }
  const aimed = { ...second, progress: { hours: 0, goalHours: 10 } }
  const all = [shot, aimed, ...others]
  expect(filterTargets(all, { ...NO_FILTERS, unshot: true })).toEqual([aimed, ...others])
  expect(filterTargets(all, NO_FILTERS)).toEqual(all)
  expect(describeFilters({ ...NO_FILTERS, unshot: true }, [])).toEqual(['Not shot yet'])
})

test('offers longer times for several nights, and always the one chosen', () => {
  expect(hourChoices(0, false)).toEqual([2, 3, 4, 6])
  expect(hourChoices(0, true)).toEqual([2, 3, 4, 6, 10, 15, 20, 30, 40])
  // Chosen for several nights, then back to one.
  expect(hourChoices(20, false)).toEqual([2, 3, 4, 6, 20])
})
