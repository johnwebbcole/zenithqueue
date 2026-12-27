import { describe, expect, test } from 'vitest'
import { FILTERS, RIGS } from '../data/gear.js'
import { TARGETS } from '../data/targets.js'
import { nightOf } from './sky.js'
import { moonUp, planForRig, planRows, planValue } from './tonightPlan.js'

/** @typedef {import('./planner.js').Block} Block */

const site = { name: 'Huntsville', lat: 34.7304, lon: -86.5861, elevM: 190, tz: 'America/Chicago' }
const rig = /** @type {import('./gear.js').Rig} */ (RIGS[1])
const options = (/** @type {string} */ date, alt = 0) => {
  const night = nightOf(date, site)
  if (!night) throw new Error('expected darkness')
  return { site, trees: [{ az: 0, alt }], rig, filters: FILTERS, night }
}

const at = (/** @type {number} */ minutes) => new Date(Date.UTC(2027, 0, 9) + minutes * 60_000)
const block = (/** @type {string} */ targetId, /** @type {number} */ from, /** @type {number} */ to) =>
  /** @type {Block} */ ({ targetId, filter: 'l-pro', start: at(from), end: at(to), endsBecause: 'trees' })
const candidate = (/** @type {string} */ id, /** @type {number} */ total) =>
  /** @type {import('./tonight.js').ClearTarget} */ (
    /** @type {unknown} */ ({ target: { id }, filter: { id: 'l-pro' }, windows: [], score: { total } })
  )

test('a plan is worth each score times its minutes after setup', () => {
  // 80 × (100 - 10) + 50 × (90 - 10)
  expect(planValue([block('a', 0, 100), block('b', 100, 190)], [candidate('a', 80), candidate('b', 50)])).toBe(11_200)
  expect(planValue([], [])).toBe(0)
})

test('one row for each target in the plan, in the order first shot', () => {
  const candidates = [candidate('a', 80), candidate('b', 50), candidate('unplanned', 90)]
  const blocks = [block('b', 0, 100), block('a', 100, 200), block('b', 200, 300)]
  const rows = planRows({ blocks, candidates })
  expect(rows.map((row) => [row.target.id, row.blocks.length])).toEqual([
    ['b', 2],
    ['a', 1],
  ])
})

describe('a scope’s night', () => {
  test('counts its targets and values its plan', () => {
    const plan = planForRig(TARGETS, options('2027-01-08'))
    expect(plan.rig).toBe(rig)
    expect(plan.targets).toBe(new Set(plan.blocks.map((b) => b.targetId)).size)
    expect(plan.targets).toBeGreaterThan(0)
    expect(plan.value).toBeCloseTo(planValue(plan.blocks, plan.candidates))
  })

  test('is worth no less without the moon, and more when it is bright', () => {
    const full = planForRig(TARGETS, options('2027-01-22'))
    expect(full.moonlessValue).toBeGreaterThan(full.value)
  })

  test('has nothing when trees cover the sky', () => {
    expect(planForRig(TARGETS, options('2027-01-08', 89))).toMatchObject({ blocks: [], value: 0, moonlessValue: 0 })
  })
})

describe('the moon through a night', () => {
  test('stays down near new moon', () => {
    // New moon fell on January 7, 2027.
    expect(moonUp(options('2027-01-07').night, site).stretches).toEqual([])
  })

  test('is up nearly all night at full moon', () => {
    // Full moon fell on January 22, 2027.
    const { night } = options('2027-01-22')
    const { stretches, lit, curve } = moonUp(night, site)
    const minutes = stretches.reduce((sum, s) => sum + (+s.end - +s.start) / 60_000, 0)
    expect(minutes).toBeGreaterThan(0.9 * ((+night.end - +night.start) / 60_000))
    expect(lit).toBeGreaterThan(0.98)
    expect(curve.length).toBeGreaterThan(100)
  })
})

// Both scopes, as Tonight plans them, on a long winter night with no trees to thin the list.
test('the full target list is planned in under a second', () => {
  const night = nightOf('2027-12-15', site)
  if (!night) throw new Error('no darkness')
  const began = performance.now()
  for (const rig of RIGS) planForRig(TARGETS, { site, trees: [], rig, filters: FILTERS, night })
  expect(performance.now() - began).toBeLessThan(1000)
})
