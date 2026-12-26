import { describe, expect, test } from 'vitest'
import { RIGS } from '../data/gear.js'
import { OVERHEAD, frameCount, shotsFor, spreadByLength } from './frames.js'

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
})
