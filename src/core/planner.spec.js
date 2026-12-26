import { describe, expect, test } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { FILTERS, RIGS } from '../data/gear.js'
import { TARGETS } from '../data/targets.js'
import { parseHzn } from './horizon.js'
import { moonAllows, moonAt, moonFrom } from './moon.js'
import { MIN_BLOCK_MINUTES, SWITCH_MINUTES, planNight } from './planner.js'
import { STEP_MINUTES, altAz, limitAlt, nightOf } from './sky.js'
import { MARGIN_DEG, clearTargets } from './tonight.js'

/** @typedef {Parameters<typeof planNight>[0][number]} Candidate */
/** @typedef {import('./planner.js').Block} Block */
/** @typedef {[from: number, to: number, endsBecause?: import('./sky.js').EndReason]} Span  minutes after dusk */

const MINUTE = 60_000
const dusk = new Date('2027-01-09T00:00:00Z')
const at = (/** @type {number} */ minutes) => new Date(+dusk + minutes * MINUTE)
const nightLasting = (/** @type {number} */ minutes) => ({ start: dusk, end: at(minutes) })

/** @returns {Candidate} */
const candidate = (/** @type {string} */ id, /** @type {number} */ total, /** @type {Span[]} */ ...spans) => ({
  target: { id },
  filter: { id: `${id}-filter` },
  score: { total },
  windows: spans.map(([from, to, endsBecause = 'trees']) => ({
    start: at(from),
    end: at(to),
    minutes: to - from,
    endsBecause,
  })),
})

/** Blocks as [target, minutes after dusk, minutes after dusk, reason], to compare at a glance. */
const brief = (/** @type {Block[]} */ blocks) =>
  blocks.map((b) => [b.targetId, (+b.start - +dusk) / MINUTE, (+b.end - +dusk) / MINUTE, b.endsBecause])

/**
 * @template T
 * @param {T | null | undefined} value
 * @returns {T}
 */
const must = (value) => {
  if (value == null) throw new Error('expected a value')
  return value
}

// The rules and the value are written out again here, so a mistake in the planner can't hide in both.
const worth = (/** @type {Candidate[]} */ candidates, /** @type {{ targetId: string, start: Date, end: Date }[]} */ blocks) =>
  blocks.reduce((sum, { targetId, start, end }) => {
    const { score } = must(candidates.find((c) => c.target.id === targetId))
    return sum + score.total * ((+end - +start) / MINUTE - 10)
  }, 0)

function expectRulesKept(
  /** @type {Block[]} */ blocks,
  /** @type {Candidate[]} */ candidates,
  /** @type {import('./sky.js').Night} */ night,
) {
  let free = +night.start
  blocks.forEach((block, i) => {
    const { filter, windows } = must(candidates.find((c) => c.target.id === block.targetId))
    const window = must(windows.find((w) => w.start <= block.start && w.end >= block.end))
    expect(block.filter).toBe(filter.id)
    expect(+block.start).toBeGreaterThanOrEqual(free)
    expect(+block.end - +block.start).toBeGreaterThanOrEqual(90 * MINUTE)
    const leftEarly = block.end < window.end
    expect(block.endsBecause).toBe(leftEarly ? 'better target' : window.endsBecause)
    // Leaving early only makes sense when the next target takes over at once.
    if (leftEarly) expect(blocks[i + 1]?.start).toEqual(block.end)
    free = +block.end
  })
  expect(free).toBeLessThanOrEqual(+night.end)
}

/** The most any plan can be worth, found by trying every one. Only for a few targets and steps. */
function bruteForce(/** @type {Candidate[]} */ candidates, /** @type {number} */ nightMinutes, from = 0) {
  let best = 0
  for (const { score, windows } of candidates) {
    for (const w of windows) {
      const [opens, closes] = [(+w.start - +dusk) / MINUTE, Math.min((+w.end - +dusk) / MINUTE, nightMinutes)]
      for (let start = Math.max(from, opens); start + 90 <= closes; start += 5) {
        for (let end = start + 90; end <= closes; end += 5) {
          best = Math.max(best, score.total * (end - start - 10) + bruteForce(candidates, nightMinutes, end))
        }
      }
    }
  }
  return best
}

/** Takes the best target that is clear at each moment, and stays until its window ends. */
function greedy(/** @type {Candidate[]} */ candidates, /** @type {number} */ nightMinutes) {
  /** @type {{ targetId: string, start: Date, end: Date }[]} */
  const blocks = []
  for (let now = 0; now < nightMinutes; ) {
    const open = candidates
      .flatMap((c) => c.windows.map((w) => ({ targetId: c.target.id, total: c.score.total, w })))
      .filter(({ w }) => w.start <= at(now) && +w.end - +at(now) >= 90 * MINUTE)
      .sort((a, b) => b.total - a.total)[0]
    if (open) blocks.push({ targetId: open.targetId, start: at(now), end: open.w.end })
    now = open ? (+open.w.end - +dusk) / MINUTE : now + 5
  }
  return blocks
}

/** Repeatable random numbers, 0 to 1 (mulberry32). */
function randomFrom(/** @type {number} */ seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

/** Targets with one or two windows of any length, some too short to use. */
function randomCandidates(/** @type {() => number} */ random, /** @type {number} */ count, /** @type {number} */ steps) {
  const whole = (/** @type {number} */ below) => Math.floor(random() * below)
  const reasons = /** @type {const} */ (['trees', 'low', 'moon'])
  return Array.from({ length: count }, (_, i) => {
    /** @type {Span[]} */
    const spans = []
    let from = whole(steps / 2)
    for (let left = 1 + whole(2); left > 0 && from < steps; left--) {
      const to = Math.min(steps, from + 1 + whole(steps))
      spans.push([from * 5, to * 5, to === steps ? 'dawn' : reasons[whole(3)]])
      from = to + 2 + whole(10)
    }
    // Whole tens make ties common.
    const total = random() < 0.3 ? 10 * (1 + whole(10)) : 1 + random() * 99
    return candidate(`t${i}`, total, ...spans)
  })
}

test('a switch costs 10 minutes, and a block lasts at least 90 with that inside it', () => {
  expect(SWITCH_MINUTES).toBe(10)
  expect(MIN_BLOCK_MINUTES).toBe(90)
  expect(STEP_MINUTES).toBe(5)
})

describe('fixed nights', () => {
  test('no targets, or none with a window, gives no blocks', () => {
    expect(planNight([], nightLasting(600))).toEqual([])
    expect(planNight([candidate('a', 80)], nightLasting(600))).toEqual([])
  })

  test('uses a 90-minute window and leaves out an 85-minute one', () => {
    expect(planNight([candidate('a', 80, [100, 185])], nightLasting(600))).toEqual([])
    expect(brief(planNight([candidate('a', 80, [100, 190])], nightLasting(600)))).toEqual([['a', 100, 190, 'trees']])
  })

  test('a night too short for a block has none', () => {
    expect(planNight([candidate('a', 80, [0, 85, 'dawn'])], nightLasting(85))).toEqual([])
  })

  test('gives each block its filter, and ends it with its window', () => {
    expect(planNight([candidate('a', 80, [100, 400, 'moon'])], nightLasting(600))).toEqual([
      { targetId: 'a', filter: 'a-filter', start: at(100), end: at(400), endsBecause: 'moon' },
    ])
  })

  test('uses both windows of one target, with a gap while nothing is clear', () => {
    const rosette = candidate('rosette', 70, [30, 345], [420, 600, 'dawn'])
    expect(brief(planNight([rosette], nightLasting(600)))).toEqual([
      ['rosette', 30, 345, 'trees'],
      ['rosette', 420, 600, 'dawn'],
    ])
  })

  test('leaves a target early for a better one, once it has had its 90 minutes', () => {
    const plan = (/** @type {number} */ clears) =>
      brief(planNight([candidate('good', 50, [0, 400]), candidate('better', 90, [clears, 600])], nightLasting(600)))
    expect(plan(200)).toEqual([
      ['good', 0, 200, 'better target'],
      ['better', 200, 600, 'trees'],
    ])
    // Holding the better one back to 90 costs 20 × 90, and buys 80 × 50.
    expect(plan(70)).toEqual([
      ['good', 0, 90, 'better target'],
      ['better', 90, 600, 'trees'],
    ])
  })

  test('does not switch for a gain smaller than the switch costs', () => {
    const plan = (/** @type {number} */ total) =>
      planNight([candidate('a', 60, [0, 600]), candidate('b', total, [300, 600])], nightLasting(600))
    // Switching at 300 gains 290 × b and gives up 300 × 60.
    expect(plan(62)).toHaveLength(1)
    expect(plan(63)).toHaveLength(2)
  })

  test('returns to a target after a better one that is clear only briefly', () => {
    expect(brief(planNight([candidate('a', 40, [0, 600]), candidate('b', 90, [200, 320])], nightLasting(600)))).toEqual([
      ['a', 0, 200, 'better target'],
      ['b', 200, 320, 'trees'],
      ['a', 320, 600, 'trees'],
    ])
  })

  test('fills the end of the night that taking the best target now leaves empty', () => {
    const candidates = [candidate('best', 80, [0, 480]), candidate('late', 75, [200, 560, 'dawn'])]
    const blocks = greedy(candidates, 560)
    expect(blocks.at(-1)?.end).toEqual(at(480))

    const plan = planNight(candidates, nightLasting(560))
    expect(brief(plan)).toEqual([
      ['best', 0, 470, 'better target'],
      ['late', 470, 560, 'dawn'],
    ])
    expect(worth(candidates, plan)).toBeGreaterThan(worth(candidates, blocks))
  })

  test('stays inside the night it is given', () => {
    const a = candidate('a', 80, [0, 600])
    expect(brief(planNight([a], { start: at(202), end: at(498) }))).toEqual([['a', 205, 495, 'dawn']])
  })
})

describe('ties', () => {
  test('go to the higher score, then the target id, whatever order they arrive in', () => {
    const same = [candidate('b', 60, [0, 300]), candidate('a', 60, [0, 300])]
    expect(brief(planNight(same, nightLasting(300)))).toEqual([['a', 0, 300, 'trees']])
    expect(planNight(same.toReversed(), nightLasting(300))).toEqual(planNight(same, nightLasting(300)))

    // 80 × 90 and 60 × 120 are both 7200, and overlap so only one fits.
    const level = [candidate('a', 60, [0, 130]), candidate('b', 80, [0, 100])]
    expect(brief(planNight(level, nightLasting(130)))).toEqual([['b', 0, 100, 'trees']])
  })

  test('go to the higher score even when the lower one could start sooner', () => {
    // 64 × 100 and 80 × 80 are both 6400.
    const level = [candidate('a', 64, [0, 110]), candidate('b', 80, [5, 95])]
    expect(brief(planNight(level, nightLasting(110)))).toEqual([['b', 5, 95, 'trees']])
  })

  test('between equals, stays on a target as long as it can', () => {
    const plan = planNight([candidate('a', 70.1, [0, 300]), candidate('b', 70.1, [100, 500])], nightLasting(500))
    expect(brief(plan)).toEqual([
      ['a', 0, 300, 'trees'],
      ['b', 300, 500, 'trees'],
    ])
  })
})

describe('generated nights', () => {
  test.each([
    { steps: 40, targets: 4, nights: 150 },
    { steps: 60, targets: 3, nights: 25 }, // long enough for three blocks
  ])('$targets targets over $steps steps are worth as much as brute force finds', ({ steps, targets, nights }) => {
    const random = randomFrom(steps)
    let most = 0
    for (let i = 0; i < nights; i++) {
      const candidates = randomCandidates(random, targets, steps)
      const plan = planNight(candidates, nightLasting(steps * 5))
      expectRulesKept(plan, candidates, nightLasting(steps * 5))
      expect(worth(candidates, plan)).toBeCloseTo(bruteForce(candidates, steps * 5), 2)
      most = Math.max(most, plan.length)
    }
    expect(most).toBe(Math.floor(steps / 18))
  })

  test('longer ones keep every rule, never lose to greedy, and ignore the order of the list', () => {
    const random = randomFrom(12)
    let wins = 0
    for (let i = 0; i < 100; i++) {
      const candidates = randomCandidates(random, 12, 144)
      const night = nightLasting(720)
      const plan = planNight(candidates, night)
      expectRulesKept(plan, candidates, night)
      const margin = worth(candidates, plan) - worth(candidates, greedy(candidates, 720))
      expect(margin).toBeGreaterThan(-0.01)
      if (margin > 1) wins++
      expect(planNight(candidates.toReversed(), night)).toEqual(plan)
    }
    expect(wins).toBeGreaterThan(50)
  })

  test('50 targets over 14 hours take under a second', () => {
    const candidates = randomCandidates(randomFrom(50), 50, 168)
    const began = performance.now()
    planNight(candidates, nightLasting(840))
    expect(performance.now() - began).toBeLessThan(1000)
  })
})

// City-center coordinates, as published.
const huntsville = { name: 'Huntsville', lat: 34.7304, lon: -86.5861, elevM: 190, tz: 'America/Chicago' }
const madeUpTrees = [
  { az: 0, alt: 35 },
  { az: 90, alt: 10 },
  { az: 180, alt: 30 },
  { az: 225, alt: 50 },
  { az: 270, alt: 25 },
]

/** Looks at every step of every block, without going through the windows. */
function expectClearThroughout(
  /** @type {Block[]} */ blocks,
  /** @type {import('./horizon.js').HorizonPoint[]} */ trees,
  /** @type {import('./gear.js').Rig} */ rig,
) {
  for (const { targetId, filter: filterId, start, end } of blocks) {
    const target = must(TARGETS.find((t) => t.id === targetId))
    const filter = must(FILTERS.find((f) => f.id === filterId))
    for (let t = +start; t <= +end; t += 5 * MINUTE) {
      const time = new Date(t)
      const { alt, az } = altAz(target, huntsville, time)
      expect(alt).toBeGreaterThanOrEqual(limitAlt(trees, az, { minAltDeg: rig.minAltDeg, marginDeg: MARGIN_DEG }))
      expect(moonAllows(filter, moonFrom(target, moonAt(huntsville, time)))).toBe(true)
    }
  }
}

describe.each(RIGS)('real targets behind made-up trees with the $name', (rig) => {
  // Near new, half and full moon, and a short summer night.
  test.each(['2027-01-08', '2027-01-15', '2027-01-22', '2027-06-20'])('%s: every block is clear from start to end', (date) => {
    const night = must(nightOf(date, huntsville))
    const candidates = clearTargets(TARGETS, { site: huntsville, trees: madeUpTrees, rig, filters: FILTERS, night })
    const plan = planNight(candidates, night)
    expect(plan.length).toBeGreaterThan(0)
    expectRulesKept(plan, candidates, night)
    expectClearThroughout(plan, madeUpTrees, rig)
  })
})

// The order in the design's example. Everything else is worked out from the private mask as this runs.
const designOrder = { f10: ['m76', 'm1', 'm97'], f4: ['ic1805', 'ic443', 'leo-triplet'] }
const hzn = new URL('../../Back Yard 4.hzn', import.meta.url)
describe.skipIf(!existsSync(hzn))('Back Yard 4 on January 8, 2027', () => {
  test.each(/** @type {const} */ (['f10', 'f4']))('the %s plan is worth at least the design’s example', (id) => {
    const trees = parseHzn(readFileSync(hzn, 'utf8'))
    const rig = must(RIGS.find((r) => r.id === id))
    const night = must(nightOf('2027-01-08', huntsville))
    const candidates = clearTargets(TARGETS, { site: huntsville, trees, rig, filters: FILTERS, night })
    const plan = planNight(candidates, night)
    expectRulesKept(plan, candidates, night)
    expectClearThroughout(plan, trees, rig)

    // As in the example, each target in turn is shot until its window ends.
    let free = night.start
    const example = designOrder[id].map((targetId) => {
      const windows = must(candidates.find((c) => c.target.id === targetId)).windows
      const window = must(windows.find((w) => +w.end - Math.max(+w.start, +free) >= 90 * MINUTE))
      const start = window.start > free ? window.start : free
      free = window.end
      return { targetId, start, end: window.end }
    })
    expect(worth(candidates, plan)).toBeGreaterThanOrEqual(worth(candidates, example))
  })
})
