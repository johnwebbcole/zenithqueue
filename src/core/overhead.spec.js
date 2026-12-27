import { describe, expect, test } from 'vitest'
import { OVERHEAD } from './frames.js'
import { GAP_LIMIT_MINUTES, NIGHTS_NEEDED, allowancesFrom, measureOverhead, overheadShare } from './overhead.js'
import { SWITCH_MINUTES } from './planner.js'

/** @typedef {import('./progress.js').NightFrames} NightFrames */

/**
 * A made-up night: a frame for each target named, each followed by a gap in seconds.
 * @param {number} day
 * @param {[target: string | null, gapAfter: number][]} frames
 * @param {number} [seconds]
 * @returns {NightFrames}
 */
function night(day, frames, seconds = 300) {
  let at = Date.UTC(2027, 0, day, 1)
  return {
    date: `2027-01-${String(day).padStart(2, '0')}`,
    frames: frames.map(([target, gapAfter]) => {
      const start = new Date(at).toISOString()
      at += 1000 * (seconds + gapAfter)
      return { start, seconds, target, filter: 'l-pro' }
    }),
  }
}

/** @returns {[string, number][]} ten frames of one target, then the gap before the next */
const ten = (/** @type {string} */ target, /** @type {number} */ gap, /** @type {number} */ last) =>
  Array.from({ length: 10 }, (_, i) => [target, i === 9 ? last : gap])

const threeOf = (/** @type {(day: number) => [string | null, number][]} */ frames) => [5, 6, 7].map((day) => night(day, frames(day)))

const few = { value: null, nights: 0, why: 'few' }

test('gaps over 30 minutes are clouds or breaks, and three nights are needed', () => {
  expect(GAP_LIMIT_MINUTES).toBe(30)
  expect(NIGHTS_NEEDED).toBe(3)
})

describe('known gaps give back the known times', () => {
  test('between frames, and between targets', () => {
    const measured = measureOverhead(threeOf(() => [...ten('a', 14, 720), ...ten('b', 14, 0)]))
    expect(measured.gapSec).toEqual({ value: 14, nights: 3, why: null })
    expect(measured.setupMin).toEqual({ value: 12, nights: 3, why: null })
  })

  test('takes the middle night, so one odd one does not count for much', () => {
    const gaps = [10, 12, 50]
    const nights = gaps.map((gap, i) => night(5 + i, [...ten('a', gap, 60 * gap), ...ten('b', gap, 0)].slice(0, 20)))
    const measured = measureOverhead(nights)
    expect(measured.gapSec.value).toBeCloseTo(12, 6)
    // 10, 12 and 50 minutes, and the last is too long to be setup.
    expect(measured.setupMin).toEqual({ value: 11, nights: 2, why: 'few' })
  })

  test('dithering every third frame is spread over all of them', () => {
    // Downloads of 2 s, with a 20 s dither after each third frame: 8 s a frame.
    const frames = () => Array.from({ length: 19 }, (_, i) => /** @type {[string, number]} */ (['a', i % 3 === 2 ? 20 : 2]))
    expect(measureOverhead(threeOf(frames)).gapSec.value).toBeCloseTo(8, 6)
  })
})

describe('refocusing', () => {
  /** Thirty frames of one target, with a longer gap after some of them. */
  const long = (/** @type {number[]} */ gaps) => () =>
    Array.from({ length: 30 }, (_, i) => /** @type {[string, number]} */ (['a', gaps[(i - 4) / 6] ?? 12]))

  test('shows as longer gaps within one target, and is counted on top of the usual gap', () => {
    const measured = measureOverhead(threeOf(long([192, 192, 192])))
    expect(measured.refocusMin).toEqual({ value: 3, nights: 3, why: null })
    expect(measured.gapSec.value).toBeCloseTo(12, 6)
  })

  test('the longest pause of a turn may be the meridian flip, so it is left out', () => {
    expect(measureOverhead(threeOf(long([192, 900, 192]))).refocusMin.value).toBeCloseTo(3, 6)
    expect(measureOverhead(threeOf(long([900]))).refocusMin).toEqual({ value: null, nights: 0, why: 'unclear' })
  })

  test('is unknown when nothing stands out from dithering', () => {
    const measured = measureOverhead(threeOf(() => ten('a', 14, 0)))
    expect(measured.refocusMin).toEqual({ value: null, nights: 0, why: 'unclear' })
  })

  test('is unknown when long gaps are as common as dithering', () => {
    const frames = () => Array.from({ length: 30 }, (_, i) => /** @type {[string, number]} */ (['a', i % 3 === 2 ? 90 : 3]))
    const measured = measureOverhead(threeOf(frames))
    expect(measured.refocusMin.why).toBe('unclear')
    // They still cost time, so they count as dithering: 90 s in every third gap.
    expect(measured.gapSec.value).toBeCloseTo((9 * 90 + 20 * 3) / 29, 6)
  })

  test('is unknown when the long gaps are all different, as clouds are', () => {
    const measured = measureOverhead(threeOf(long([80, 400, 900, 1700])))
    expect(measured.refocusMin).toMatchObject({ value: null, why: 'unclear' })
  })
})

describe('what is ignored', () => {
  test('a two-hour cloud gap', () => {
    const cloudy = () => [...ten('a', 14, 14).slice(1), ...ten('a', 14, 720), ...ten('b', 14, 7200), ...ten('b', 14, 7200), ...ten('c', 14, 0)]
    const measured = measureOverhead(threeOf(cloudy))
    expect(measured.gapSec.value).toBeCloseTo(14, 6)
    expect(measured.setupMin.value).toBe(12)
    expect(measured.refocusMin.value).toBeNull()
  })

  test('two nights are not enough, and say how many there are', () => {
    const two = threeOf(() => [...ten('a', 14, 720), ...ten('b', 14, 0)]).slice(0, 2)
    const measured = measureOverhead(two)
    expect(measured.gapSec).toMatchObject({ nights: 2, why: 'few' })
    expect(measured.setupMin).toMatchObject({ nights: 2, why: 'few' })
    expect(allowancesFrom(measured)).toEqual({ setupMin: SWITCH_MINUTES, gapSec: null, refocusMin: null })
  })

  test('one frame alone, and no nights at all', () => {
    for (const nights of [threeOf(() => [['a', 0]]), []]) {
      expect(measureOverhead(nights)).toEqual({ setupMin: few, gapSec: few, refocusMin: few })
    }
  })

  test('frames that overlap, as from two cameras', () => {
    const { date, frames } = night(5, ten('a', 10, 0))
    const both = frames.flatMap((f) => [f, { ...f, target: 'b', start: new Date(Date.parse(f.start) + 100_000).toISOString() }])
    expect(measureOverhead([{ date, frames: both }]).setupMin).toEqual(few)
  })

  test('gaps between two names that match no target, which may or may not be the same', () => {
    const measured = measureOverhead(threeOf(() => [[null, 700], [null, 14], [null, 0]]))
    expect(measured.setupMin).toEqual(few)
    expect(measured.gapSec).toEqual(few)
    // One that isn't in the list is certainly not one that is.
    expect(measureOverhead(threeOf(() => [[null, 720], ['a', 0]])).setupMin.value).toBe(12)
  })
})

describe('what the frame counts use', () => {
  const measured = measureOverhead(threeOf(() => [...ten('a', 15, 720), ...ten('b', 15, 0)]))

  test('the measured times, unless the guess is preferred', () => {
    expect(allowancesFrom(measured)).toEqual({ setupMin: 12, gapSec: 15, refocusMin: null })
    expect(allowancesFrom(measured, ['setupMin'])).toEqual({ setupMin: 10, gapSec: 15, refocusMin: null })
    expect(allowancesFrom(measured, ['gapSec', 'setupMin'])).toEqual({ setupMin: 10, gapSec: null, refocusMin: null })
  })

  test('a gap is the same seconds whatever the exposure, and the guess a share of it', () => {
    expect(overheadShare(15, 300)).toBeCloseTo(0.05, 9)
    expect(overheadShare(15, 60)).toBeCloseTo(0.25, 9)
    expect(overheadShare(null, 60)).toBe(OVERHEAD)
  })
})
