import { describe, expect, test, vi } from 'vitest'
import { FILTERS, RIGS } from '../data/gear.js'
import { TARGETS } from '../data/targets.js'
import { planNight } from './planner.js'
import { scoreTarget } from './score.js'
import { nightOf, trackTarget } from './sky.js'
import { clearTargets } from './tonight.js'
import { finishingWork, moonUp, planForRig, planForRigs, planRows, planValue } from './tonightPlan.js'

// The real one, counted.
vi.mock('./sky.js', async (importOriginal) => {
  const sky = /** @type {typeof import('./sky.js')} */ (await importOriginal())
  return { ...sky, trackTarget: vi.fn(sky.trackTarget) }
})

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

describe('what nearly finished targets add to a plan', () => {
  const near = (/** @type {string} */ id, /** @type {number} */ total, /** @type {number} */ hours, goalHours = 20) => ({
    ...candidate(id, total),
    target: /** @type {import('./target.js').Target} */ (/** @type {unknown} */ ({ id, names: [`Name ${id}`] })),
    progress: { hours, goalHours },
  })
  // Each turn is 90 minutes after setup.
  const blocks = [block('a', 0, 100), block('b', 100, 200)]

  test('a quarter again of what shooting it is worth, naming the one that adds most', () => {
    expect(finishingWork(blocks, [near('a', 80, 16), near('b', 50, 17)])).toEqual({
      extra: 0.25 * (80 * 90 + 50 * 90),
      nearlyDone: { name: 'Name a', hoursLeft: 4 },
    })
  })

  test('counts no more time than it still needs, over all its turns', () => {
    const twice = [block('a', 0, 100), block('a', 100, 200)]
    expect(finishingWork(twice, [near('a', 80, 18)]).extra).toBe(0.25 * 80 * 120)
  })

  test('nothing far from its goal, finished, without a goal, or not planned', () => {
    const none = { extra: 0 }
    expect(finishingWork(blocks, [near('a', 80, 14.9), near('b', 50, 20)])).toEqual(none)
    expect(finishingWork(blocks, [{ ...near('a', 80, 16), progress: { hours: 16 } }, candidate('b', 50)])).toEqual(none)
    expect(finishingWork(blocks, [candidate('a', 80), near('unplanned', 90, 19)])).toEqual(none)
    expect(finishingWork(blocks, [near('a', 80, 15)]).extra).toBeGreaterThan(0)
  })

  test('is worked out for a scope’s night, and changes neither its plan nor its value', () => {
    const night = options('2027-01-08')
    const without = planForRig(TARGETS, night)
    const id = /** @type {Block} */ (without.blocks[0]).targetId
    const plan = planForRig(TARGETS, { ...night, progress: { [id]: { hours: 8, goalHours: 10 } } })
    expect(plan.blocks).toEqual(without.blocks)
    expect(plan.value).toBe(without.value)
    expect(plan.extra).toBeGreaterThan(0)
    expect(plan.moonlessExtra).toBeGreaterThan(0)
    expect(plan.nearlyDone?.hoursLeft).toBe(2)
    expect(without).toMatchObject({ extra: 0, moonlessExtra: 0 })
  })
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

describe('targets too small for the scope (D-47)', () => {
  // The f/4 at a tenth of its focal length: 5% of its frame is about 1 degree.
  const wide = { ...rig, focalMm: rig.focalMm / 10 }
  const night = { ...options('2027-01-22'), rig: wide }
  const plan = planForRig(TARGETS, night)
  const isSmall = (/** @type {import('./target.js').Target} */ { sizeArcmin }) => sizeArcmin[0] < 60

  test('are left out of the plan’s value with the moon and without', () => {
    const large = planForRig(TARGETS.filter((target) => !isSmall(target)), night)
    expect(plan.blocks).toEqual(large.blocks)
    expect(plan.value).toBe(large.value)
    expect(plan.moonlessValue).toBe(large.moonlessValue)
    expect(plan.moonlessValue).toBeGreaterThan(0)
  })

  test('stay among the candidates, marked, with the scores they had', () => {
    const small = plan.candidates.filter(({ target }) => isSmall(target))
    expect(small.length).toBeGreaterThan(0)
    for (const { target, tooSmall, windows, filter, score } of small) {
      expect(tooSmall, target.id).toBe(true)
      const usable = windows.filter(({ minutes }) => minutes >= 90)
      expect(score.parts, target.id).toMatchObject({
        frameFit: scoreTarget(target, [], wide, filter).parts.frameFit,
        clearTime: 30 * Math.min(1, usable.reduce((sum, { minutes }) => sum + minutes, 0) / 240),
      })
    }
    expect(plan.candidates.filter(({ target }) => !isSmall(target)).every(({ tooSmall }) => !tooSmall)).toBe(true)
  })
})

describe('every scope’s night', () => {
  // A higher floor on one scope, so that anything it wrongly shared with the other would show.
  const rigs = RIGS.map((each, i) => (i ? each : { ...each, minAltDeg: 45 }))
  const trees = Array.from({ length: 36 }, (_, i) => ({ az: i * 10, alt: 20 + (i % 5) * 6 }))
  const scopes = (/** @type {string} */ date, at = site) => {
    const night = nightOf(date, at)
    if (!night) throw new Error('expected darkness')
    return { site: at, trees, filters: FILTERS, night }
  }

  test('works out each target’s track once, for both scopes and without the moon', () => {
    const tracked = vi.mocked(trackTarget)
    tracked.mockClear()
    planForRigs(TARGETS, rigs, scopes('2027-01-22'))
    expect(tracked).toHaveBeenCalledTimes(TARGETS.length)
  })

  test('works them out once for a scope planned on its own', () => {
    const tracked = vi.mocked(trackTarget)
    tracked.mockClear()
    planForRig(TARGETS, { ...scopes('2027-01-22'), rig })
    expect(tracked).toHaveBeenCalledTimes(TARGETS.length)
  })

  // New moon, full moon, and a half moon that sets during the night.
  test.each(['2027-01-07', '2027-01-22', '2027-09-07'])('plans each scope as if it were alone on %s', (date) => {
    const options = scopes(date)
    const moonDown = () => ({ alt: -90, lit: 0, ra: 0, dec: 0 })
    const plans = planForRigs(TARGETS, rigs, options)
    expect(plans.map((plan) => plan.rig)).toEqual(rigs)
    for (const [i, scope] of rigs.entries()) {
      const candidates = clearTargets(TARGETS, { ...options, rig: scope })
      const moonless = clearTargets(TARGETS, { ...options, rig: scope }, moonDown)
      const blocks = planNight(candidates, options.night)
      expect(plans[i]?.candidates).toEqual(candidates)
      expect(plans[i]?.blocks).toEqual(blocks)
      expect(plans[i]?.moonlessValue).toBe(planValue(planNight(moonless, options.night), moonless))
    }
  })

  test('keeps nothing from one site or date for the next', () => {
    const miami = { name: 'Miami', lat: 25.7617, lon: -80.1918, elevM: 2, tz: 'America/New_York' }
    const first = planForRigs(TARGETS, rigs, scopes('2027-01-08'))
    const moved = planForRigs(TARGETS, rigs, scopes('2027-01-08', miami))
    const later = planForRigs(TARGETS, rigs, scopes('2027-03-08'))
    expect(moved.map((plan) => plan.blocks)).not.toEqual(first.map((plan) => plan.blocks))
    expect(later.map((plan) => plan.blocks)).not.toEqual(first.map((plan) => plan.blocks))
    expect(planForRigs(TARGETS, rigs, scopes('2027-01-08'))).toEqual(first)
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
  planForRigs(TARGETS, RIGS, { site, trees: [], filters: FILTERS, night })
  expect(performance.now() - began).toBeLessThan(1000)
})
