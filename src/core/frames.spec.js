import { describe, expect, test } from 'vitest'
import { RIGS } from '../data/gear.js'
import { OVERHEAD, frameCount, shotsFor, spreadByLength, waitMinutes } from './frames.js'

const five = { subSec: 300, setupMin: 10, overhead: 0.08, refocuses: 0, refocusMin: 3 }
const rig = /** @type {import('./gear.js').Rig} */ (RIGS[0])

/** @returns {{ start: Date, end: Date }} a block that many minutes long */
const block = (/** @type {number} */ minutes) => ({ start: new Date(0), end: new Date(minutes * 60_000) })

describe('frameCount', () => {
  test('counts the whole frames that fit after setup, with the overhead', () => {
    expect(frameCount(245, five)).toBe(43)
  })

  test('takes the refocuses out first', () => {
    expect(frameCount(245, { ...five, refocuses: 2 })).toBe(42)
  })

  test('is none for a block shorter than setup, or than one frame', () => {
    expect(frameCount(8, five)).toBe(0)
    expect(frameCount(15, five)).toBe(0)
  })

  test('counts a frame that fits exactly', () => {
    // 10 of setup, then exactly 25 frames of 324 seconds.
    expect(frameCount(145, five)).toBe(25)
  })
})

describe('spreadByLength', () => {
  test('gives longer blocks more, and hands out exactly the total', () => {
    expect(spreadByLength(3, [200, 100])).toEqual([2, 1])
    expect(spreadByLength(1, [100, 300])).toEqual([0, 1])
    expect(spreadByLength(2, [100, 100, 100])).toEqual([1, 1, 0])
    expect(spreadByLength(2, [])).toEqual([])
  })
})

describe('shotsFor', () => {
  const night = { subSec: 300, setupMin: 10, overhead: OVERHEAD, rig }

  test('allows one refocus for each full 2 °C, at 3 minutes', () => {
    expect([rig.refocusEveryC, rig.refocusMin]).toEqual([2, 3])
    expect(shotsFor([block(245)], { ...night, dropC: 4 })).toEqual([{ frames: 42, refocuses: 2 }])
  })

  test('allows none with no drop, or one just short of 2 °C', () => {
    expect(shotsFor([block(245)], { ...night, dropC: 0 })).toEqual([{ frames: 43, refocuses: 0 }])
    expect(shotsFor([block(245)], { ...night, dropC: 1.9 })).toEqual([{ frames: 43, refocuses: 0 }])
    expect(shotsFor([block(245)], { ...night, dropC: 2 })[0]?.refocuses).toBe(1)
  })

  test("spreads the night's refocuses over the blocks by length", () => {
    const shots = shotsFor([block(100), block(300)], { ...night, dropC: 8 })
    expect(shots.map((shot) => shot.refocuses)).toEqual([1, 3])
  })

  test('after a replan, counts a turn under way from then, with only the setup it still needs', () => {
    const counts = (/** @type {number} */ minutes) =>
      shotsFor([block(245)], { ...night, dropC: 0, from: new Date(minutes * 60_000) })[0]?.frames
    // 5.4 minutes a frame: 145 minutes left and no setup, then 241 left with 6 of setup still to go.
    expect(counts(100)).toBe(26)
    expect(counts(4)).toBe(43)
    expect(counts(-20)).toBe(43)
  })
})

describe('waitMinutes', () => {
  /** @returns {{ start: Date, end: Date }} a block from one minute of the night to another */
  const turn = (/** @type {number} */ from, /** @type {number} */ to) => ({
    start: new Date(from * 60_000),
    end: new Date(to * 60_000),
  })

  test('is the gap before a block, as minutes', () => {
    expect(waitMinutes([turn(0, 120), turn(160, 300)])).toEqual([0, 40])
  })

  test('is none before the first block, which the plan’s start time covers, or between blocks that meet', () => {
    expect(waitMinutes([turn(60, 180), turn(180, 300)])).toEqual([0, 0])
    expect(waitMinutes([])).toEqual([])
  })

  test('is counted before each block that follows a gap', () => {
    expect(waitMinutes([turn(0, 100), turn(105, 200), turn(230, 330)])).toEqual([0, 5, 30])
  })
})
