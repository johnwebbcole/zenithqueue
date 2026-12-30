import { describe, expect, test } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { FILTERS, RIGS } from '../data/gear.js'
import { TARGETS } from '../data/targets.js'
import { parseHzn } from './horizon.js'
import { moonAllows, moonAt, moonFrom } from './moon.js'
import { MIN_BLOCK_MINUTES, SWITCH_MINUTES, flipsMidBlock, planNight } from './planner.js'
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

/** The same target, crossing the meridian so many minutes after dusk. @returns {Candidate} */
const crossing = (/** @type {number} */ minutes, /** @type {Candidate} */ from) => ({ ...from, crossing: at(minutes) })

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

describe('meridian flips (D-21)', () => {
  test('a block says when its target crosses the meridian, if it does', () => {
    const plan = (/** @type {number} */ minutes) =>
      planNight([crossing(minutes, candidate('a', 80, [100, 400]))], nightLasting(600))[0]
    expect(plan(250)?.flipAt).toEqual(at(250))
    expect(plan(99)).not.toHaveProperty('flipAt')
    expect(plan(401)).not.toHaveProperty('flipAt')
  })

  test('of a target with two blocks, only the one it crosses in says so', () => {
    const plan = planNight([crossing(450, candidate('a', 80, [0, 300], [400, 600]))], nightLasting(600))
    expect(plan.map((block) => block.flipAt)).toEqual([undefined, at(450)])
  })

  test.each([
    [90, 29, false],
    [90, 30, true],
    [90, 60, true],
    [90, 61, false],
    [115, 57, true],
    [120, 60, false],
  ])('in a %s-minute block, a flip after %s minutes is a bad one: %s', (length, flip, bad) => {
    expect(flipsMidBlock({ start: at(0), end: at(length), flipAt: at(flip) })).toBe(bad)
  })

  test('a block with no flip has no bad one', () => {
    expect(flipsMidBlock({ start: at(0), end: at(90) })).toBe(false)
  })

  test('a close choice avoids a bad flip, and a clearly better target is kept despite one', () => {
    const plan = (/** @type {number} */ other) =>
      planNight([crossing(50, candidate('flips', 100, [0, 100])), candidate('other', other, [0, 100])], nightLasting(100))
    expect(plan(98)[0]?.targetId).toBe('other')
    expect(plan(97.9)[0]).toMatchObject({ targetId: 'flips', flipAt: at(50) })
  })

  test('moves the switch to keep a flip out of the middle', () => {
    const plan = planNight([crossing(62, candidate('a', 60, [0, 115])), candidate('b', 60, [80, 600])], nightLasting(600))
    // Up to 115, the flip at 62 is in the middle third. Up to 90, it is just past it.
    expect(brief(plan)).toEqual([
      ['a', 0, 90, 'better target'],
      ['b', 90, 600, 'trees'],
    ])
  })

  test('never waits under a clear sky just to move a flip', () => {
    // Stopping at 105 would put the flip past the middle third, and gain nothing.
    const plan = planNight([crossing(72, candidate('a', 60, [0, 110])), candidate('b', 60, [200, 600])], nightLasting(600))
    expect(brief(plan)[0]).toEqual(['a', 0, 110, 'trees'])
  })

  /**
   * The most a plan can be worth for each number of bad flips, found by trying every plan that
   * never waits while a target it shoots is clear.
   */
  function mostByBadFlips(/** @type {Candidate[]} */ candidates, /** @type {number} */ nightMinutes) {
    /** @type {number[]} */
    const most = [0]
    /** @returns {void} */
    const extend = (
      /** @type {number} */ from,
      /** @type {number} */ value,
      /** @type {number} */ bad,
      /** @type {boolean} */ mustFollow,
    ) => {
      if (!mustFollow) most[bad] = Math.max(most[bad] ?? 0, value)
      for (const { score, windows, crossing: flip } of candidates) {
        for (const w of windows) {
          const [opens, closes] = [(+w.start - +dusk) / MINUTE, Math.min((+w.end - +dusk) / MINUTE, nightMinutes)]
          const start = Math.max(from, opens)
          if (mustFollow && start > from) continue
          for (let end = start + 90; end <= closes; end += 5) {
            const into = flip ? (+flip - +at(start)) / MINUTE : -1
            const isBad = end - start < 120 && into >= (end - start) / 3 && into <= (2 * (end - start)) / 3
            extend(end, value + score.total * (end - start - 10), bad + (isBad ? 1 : 0), end < closes)
          }
        }
      }
    }
    extend(0, 0, 0, false)
    return most
  }

  test('generated nights have the fewest bad flips within 2% of the best, and the most value with that few', () => {
    const random = randomFrom(29)
    let avoided = 0
    let kept = 0
    for (let i = 0; i < 300; i++) {
      // Close scores, so there is often something to trade.
      const candidates = randomCandidates(random, 4, 48).map((c) =>
        crossing(Math.round(random() * 240), { ...c, score: { total: 60 + random() * 10 } }),
      )
      const night = nightLasting(240)
      const plan = planNight(candidates, night)
      expectRulesKept(plan, candidates, night)
      const most = mostByBadFlips(candidates, 240)
      const best = Math.max(...most.filter(Number.isFinite))
      const fewest = most.findIndex((value) => value >= 0.98 * best)
      expect(plan.filter(flipsMidBlock)).toHaveLength(fewest)
      expect(worth(candidates, plan)).toBeCloseTo(must(most[fewest]), 2)
      if (worth(candidates, plan) < best - 0.01) avoided++
      if (fewest > 0) kept++
      expect(planNight(candidates.toReversed(), night)).toEqual(plan)
    }
    expect(avoided).toBeGreaterThan(5)
    expect(kept).toBeGreaterThan(5)
  })
})

describe('replanning from a time (D-22)', () => {
  const replan = (
    /** @type {Candidate[]} */ candidates,
    /** @type {number} */ from,
    /** @type {{ targetId: string, since: number } | null} */ current = null,
    length = 600,
  ) =>
    planNight(candidates, nightLasting(length), {
      start: at(from),
      current: current && { targetId: current.targetId, since: at(current.since) },
    })

  test('at dusk, or before it, equals the original plan', () => {
    const random = randomFrom(20)
    for (let i = 0; i < 50; i++) {
      const candidates = randomCandidates(random, 6, 100).map((c) => crossing(random() * 500, c))
      const plan = planNight(candidates, nightLasting(500))
      expect(replan(candidates, 0, null, 500)).toEqual(plan)
      expect(replan(candidates, -30, null, 500)).toEqual(plan)
    }
  })

  test('starts now, not at the next 5-minute step, when the target is clear already', () => {
    expect(brief(replan([candidate('a', 80, [0, 600])], 202))).toEqual([['a', 202, 600, 'trees']])
    expect(brief(replan([candidate('a', 80, [205, 600])], 202))).toEqual([['a', 205, 600, 'trees']])
  })

  test('the current target pays no setup, so it wins a contest it would lose by a switch', () => {
    // 300 minutes left: 59 × 300 staying is more than 60 × 290 after a switch.
    const level = [candidate('a', 59, [0, 600]), candidate('b', 60, [0, 600])]
    expect(brief(replan(level, 300))).toEqual([['b', 300, 600, 'trees']])
    expect(brief(replan(level, 300, { targetId: 'a', since: 200 }))).toEqual([['a', 200, 600, 'trees']])
    // 57 × 300 is less.
    const behind = [candidate('a', 57, [0, 600]), candidate('b', 60, [0, 600])]
    expect(brief(replan(behind, 300, { targetId: 'a', since: 200 }))).toEqual([['b', 300, 600, 'trees']])
  })

  test('minutes already shot count toward its 90', () => {
    const candidates = [candidate('a', 50, [0, 330]), candidate('b', 60, [330, 600])]
    // 30 more minutes, after 60 or 55.
    expect(brief(replan(candidates, 300, { targetId: 'a', since: 240 }))).toEqual([
      ['a', 240, 330, 'trees'],
      ['b', 330, 600, 'trees'],
    ])
    expect(brief(replan(candidates, 300, { targetId: 'a', since: 245 }))).toEqual([['b', 330, 600, 'trees']])
  })

  test('hands over to a better target as soon as it clears, once the 90 are up', () => {
    const candidates = [candidate('a', 50, [0, 600]), candidate('b', 90, [320, 600])]
    expect(brief(replan(candidates, 300, { targetId: 'a', since: 100 }))).toEqual([
      ['a', 100, 320, 'better target'],
      ['b', 320, 600, 'trees'],
    ])
  })

  test('80 minutes before dawn, keeps the current target until its window ends', () => {
    const better = candidate('b', 99, [0, 600, 'dawn'])
    const upTo = (/** @type {number} */ end) => [candidate('a', 10, [0, end, end === 600 ? 'dawn' : 'trees']), better]
    expect(brief(replan(upTo(600), 520, { targetId: 'a', since: 200 }))).toEqual([['a', 200, 600, 'dawn']])
    // Even one only just set up, which can't reach 90.
    expect(brief(replan(upTo(600), 520, { targetId: 'a', since: 510 }))).toEqual([['a', 510, 600, 'dawn']])
    expect(brief(replan(upTo(570), 520, { targetId: 'a', since: 515 }))).toEqual([['a', 515, 570, 'trees']])
    expect(replan(upTo(600), 520)).toEqual([])
  })

  test('after dawn there is nothing, even with a current target', () => {
    const a = candidate('a', 80, [0, 600, 'dawn'])
    expect(replan([a], 600, { targetId: 'a', since: 400 })).toEqual([])
    expect(replan([a], 700, { targetId: 'a', since: 400 })).toEqual([])
  })

  test('during a gap, waits for the next target', () => {
    const candidates = [candidate('a', 80, [0, 300]), candidate('b', 60, [360, 600])]
    expect(brief(replan(candidates, 320))).toEqual([['b', 360, 600, 'trees']])
    // The one shot before the gap is no longer clear.
    expect(brief(replan(candidates, 320, { targetId: 'a', since: 0 }))).toEqual([['b', 360, 600, 'trees']])
    expect(brief(replan(candidates, 320, { targetId: 'gone', since: 0 }))).toEqual([['b', 360, 600, 'trees']])
  })

  test('a flip already made no longer counts, and one to come does (D-21)', () => {
    const plan = (/** @type {number} */ flip) =>
      replan([crossing(flip, candidate('a', 80, [0, 300]))], 260, { targetId: 'a', since: 200 })[0]
    expect(plan(250)).not.toHaveProperty('flipAt')
    expect(plan(265)?.flipAt).toEqual(at(265))
  })

  test('generated nights are worth as much as trying every plan finds', () => {
    const random = randomFrom(22)
    for (let i = 0; i < 150; i++) {
      const candidates = randomCandidates(random, 4, 48)
      const from = 5 * Math.floor(random() * 30)
      const since = from - 5 * Math.floor(random() * 25)
      const first = must(candidates[0])
      const open = first.windows.find((w) => w.start <= at(from) && w.end > at(from))
      let best = bruteForce(candidates, 240, from)
      for (let end = from + 5; open && at(end) <= open.end && end <= 240; end += 5) {
        if (end - since < 90) continue
        best = Math.max(best, first.score.total * (end - from) + bruteForce(candidates, 240, end))
      }
      const plan = replan(candidates, from, { targetId: first.target.id, since }, 240)
      const value = plan.reduce((sum, b) => {
        const staying = b.start < at(from) || (b.targetId === first.target.id && +b.start === +at(since))
        const { score } = must(candidates.find((c) => c.target.id === b.targetId))
        return sum + score.total * ((+b.end - Math.max(+b.start, +at(from))) / MINUTE - (staying ? 0 : 10))
      }, 0)
      // With nothing else to shoot, it stays on a target too short for the rules.
      if (best > 0) expect(value).toBeCloseTo(best, 2)
      else expect(plan.length).toBeLessThanOrEqual(1)
    }
  })
})

describe('replanning from a target chosen by hand (D-22)', () => {
  const replan = (
    /** @type {Candidate[]} */ candidates,
    /** @type {number} */ from,
    /** @type {string} */ targetId,
    /** @type {number} */ since,
    byHand = true,
  ) => planNight(candidates, nightLasting(600), { start: at(from), current: { targetId, since: at(since), byHand } })
  const low = candidate('low', 20, [0, 600])
  const high = candidate('high', 90, [0, 600])

  test('stays on it for its 90 minutes, though another scores higher, then follows the best plan (D-19)', () => {
    expect(brief(replan([low, high], 200, 'low', 200))).toEqual([
      ['low', 200, 290, 'better target'],
      ['high', 290, 600, 'trees'],
    ])
    // The planner's own target gives way at once, as before.
    expect(brief(replan([low, high], 200, 'low', 200, false))).toEqual([['high', 200, 600, 'trees']])
  })

  test('counts the minutes already spent on it', () => {
    expect(brief(replan([low, high], 200, 'low', 150))).toEqual([
      ['low', 150, 240, 'better target'],
      ['high', 240, 600, 'trees'],
    ])
    // Its 90 minutes are up, so it can hand over at the next step.
    expect(brief(replan([low, high], 200, 'low', 100))).toEqual([
      ['low', 100, 205, 'better target'],
      ['high', 205, 600, 'trees'],
    ])
  })

  test('stays longer than 90 minutes when that is worth more', () => {
    expect(brief(replan([low, candidate('high', 90, [350, 600])], 200, 'low', 200))).toEqual([
      ['low', 200, 350, 'better target'],
      ['high', 350, 600, 'trees'],
    ])
  })

  test('from between two steps, never plans it for under 90 minutes', () => {
    expect(brief(replan([low, high], 202, 'low', 202))[0]).toEqual(['low', 202, 295, 'better target'])
    expect(brief(replan([candidate('low', 20, [0, 295]), high], 202, 'low', 202))[0]).toEqual(['low', 202, 295, 'trees'])
  })

  test('plans freely when it can’t have 90 minutes, or is no longer clear', () => {
    const short = [candidate('low', 20, [0, 285]), high]
    expect(brief(replan(short, 200, 'low', 200))).toEqual([['high', 200, 600, 'trees']])
    // Ten minutes already spent on it are enough.
    expect(brief(replan(short, 200, 'low', 190))[0]).toEqual(['low', 190, 280, 'better target'])
    expect(brief(replan([candidate('low', 20, [0, 195]), high], 200, 'low', 50))).toEqual([['high', 200, 600, 'trees']])
    expect(brief(replan([high], 200, 'gone', 50))).toEqual([['high', 200, 600, 'trees']])
  })

  test('is kept when its flip is a bad one that can’t be avoided (D-21)', () => {
    // Its window leaves no room to move the flip out of the middle third.
    const flips = crossing(245, candidate('low', 20, [0, 295]))
    expect(brief(replan([flips, high], 200, 'low', 200)).map(([id]) => id)).toEqual(['low', 'high'])
  })

  test('generated nights are worth as much as trying every plan that stays on it finds', () => {
    const random = randomFrom(122)
    let kept = 0
    for (let i = 0; i < 150; i++) {
      const candidates = randomCandidates(random, 4, 48)
      const from = 5 * Math.floor(random() * 30)
      const since = from - 5 * Math.floor(random() * 25)
      const first = must(candidates[0])
      const open = first.windows.find((w) => w.start <= at(from) && w.end > at(from))
      let best = 0
      for (let end = from + 5; open && at(end) <= open.end && end <= 240; end += 5) {
        if (end - since < 90) continue
        best = Math.max(best, first.score.total * (end - from) + bruteForce(candidates, 240, end))
      }
      const current = { targetId: first.target.id, since: at(since) }
      const plan = planNight(candidates, nightLasting(240), { start: at(from), current: { ...current, byHand: true } })
      if (!best) {
        expect(plan).toEqual(planNight(candidates, nightLasting(240), { start: at(from), current }))
        continue
      }
      kept++
      const [turn, ...rest] = plan
      expect(turn).toMatchObject({ targetId: first.target.id, start: at(since) })
      expect(first.score.total * ((+must(turn).end - +at(from)) / MINUTE) + worth(candidates, rest)).toBeCloseTo(best, 2)
    }
    expect(kept).toBeGreaterThan(20)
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
    const random = randomFrom(50)
    const candidates = randomCandidates(random, 50, 168).map((c) => crossing(random() * 840, c))
    const began = performance.now()
    planNight(candidates, nightLasting(840))
    expect(performance.now() - began).toBeLessThan(1000)
  })
})

describe('a target too small for the scope (D-47)', () => {
  const small = (/** @type {Candidate} */ from) => ({ ...from, tooSmall: true })
  const replan = (
    /** @type {Candidate[]} */ candidates,
    /** @type {number} */ from,
    /** @type {import('./planner.js').Underway | null} */ current,
  ) => brief(planNight(candidates, nightLasting(600), { start: at(from), current }))

  test('is never planned, even when it is the only one', () => {
    expect(planNight([small(candidate('tiny', 90, [0, 600]))], nightLasting(600))).toEqual([])
  })

  test('gives its time to the others, or leaves it empty', () => {
    const others = [candidate('a', 40, [0, 200]), candidate('b', 30, [150, 400])]
    expect(brief(planNight([small(candidate('tiny', 90, [0, 600])), ...others], nightLasting(600)))).toEqual([
      ['a', 0, 200, 'trees'],
      ['b', 200, 400, 'trees'],
    ])
  })

  test('changes nothing else: the plan is the one without it', () => {
    const random = randomFrom(47)
    for (let i = 0; i < 30; i++) {
      const candidates = randomCandidates(random, 8, 144).map((c, n) => (n % 2 ? small(c) : c))
      const kept = candidates.filter((c) => !('tooSmall' in c))
      expect(planNight(candidates, nightLasting(720))).toEqual(planNight(kept, nightLasting(720)))
    }
  })

  test('chosen by hand, is kept for its turn and not planned again later', () => {
    const candidates = [small(candidate('tiny', 90, [0, 250], [400, 600])), candidate('a', 40, [150, 400])]
    expect(replan(candidates, 100, { targetId: 'tiny', since: at(100), byHand: true })).toEqual([
      ['tiny', 100, 250, 'trees'],
      ['a', 250, 400, 'trees'],
    ])
  })

  test('chosen by hand, stays when nothing else fits, however little is left', () => {
    const candidates = [small(candidate('tiny', 90, [0, 600]))]
    expect(replan(candidates, 560, { targetId: 'tiny', since: at(550), byHand: true })).toEqual([['tiny', 550, 600, 'trees']])
  })

  test('chosen by hand with too little clear time, isn’t planned later in its place', () => {
    const candidates = [small(candidate('tiny', 90, [0, 150], [300, 600])), candidate('a', 40, [100, 300])]
    expect(replan(candidates, 110, { targetId: 'tiny', since: at(110), byHand: true })).toEqual([['a', 110, 300, 'trees']])
  })

  test('isn’t planned by a replan without the choice, or for another target', () => {
    const candidates = [small(candidate('tiny', 90, [0, 600])), candidate('a', 40, [0, 300])]
    expect(replan(candidates, 100, null)).toEqual([['a', 100, 300, 'trees']])
    expect(replan(candidates, 100, { targetId: 'tiny', since: at(0) })).toEqual([['a', 100, 300, 'trees']])
    expect(replan(candidates, 100, { targetId: 'a', since: at(100), byHand: true })).toEqual([['a', 100, 300, 'trees']])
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
