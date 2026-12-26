import { describe, expect, it } from 'vitest'
import { FILTERS } from '../data/gear.js'
import { NO_FILTERS, availableMinutes, describeFilters, filterTargets } from './gallery.js'

/** Made-up rows with only what filtering reads. */
const row = (
  /** @type {string} */ id,
  /** @type {string} */ type,
  /** @type {string} */ filterId,
  /** @type {number[]} */ ...stretches
) =>
  /** @type {import('./tonight.js').ClearTarget} */ (
    /** @type {unknown} */ ({
      target: { id, type },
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
  it('can match nothing', () => {
    expect(ids({ type: 'galaxy', filterId: 'l-extreme' })).toEqual([])
  })
})

describe('describeFilters', () => {
  it('names each filter chosen', () => {
    expect(describeFilters({ filterId: 'l-pro', minHours: 4, type: 'galaxy' }, FILTERS)).toEqual([
      'Optolong L-Pro',
      '4 hours or more',
      'Galaxy',
    ])
    expect(describeFilters(NO_FILTERS, FILTERS)).toEqual([])
  })
})
