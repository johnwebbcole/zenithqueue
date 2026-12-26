import { describe, expect, it } from 'vitest'
import { frameCorners, normalizeAngle, suggestedAngle } from './framing.js'

/** @type {[number, number]} */
const FRAME = [180, 120]
const equator = { ra: 100, dec: 0 }

/** Corners as whole arcminutes east and north of the center, in the order given. */
const offsets = (/** @type {number} */ angle) =>
  frameCorners(equator, FRAME, angle).map(({ east, north }) => [Math.round(east) || 0, Math.round(north) || 0])

/** Degrees between two sky positions. */
function apart(/** @type {{ ra: number, dec: number }} */ a, /** @type {{ ra: number, dec: number }} */ b) {
  const rad = Math.PI / 180
  const cos =
    Math.sin(a.dec * rad) * Math.sin(b.dec * rad) +
    Math.cos(a.dec * rad) * Math.cos(b.dec * rad) * Math.cos((a.ra - b.ra) * rad)
  return Math.acos(Math.min(1, cos)) / rad
}

describe('frameCorners', () => {
  it('has north up and the long side east to west at 0°', () => {
    // Top east, top west, bottom west, bottom east.
    expect(offsets(0)).toEqual([[90, 60], [-90, 60], [-90, -60], [90, -60]])
  })
  it('turns from north towards east, so 90° puts the top of the frame east', () => {
    expect(offsets(90)).toEqual([[60, -90], [60, 90], [-60, 90], [-60, -90]])
  })
  it('covers the same sky at 180°, with the corners swapped', () => {
    expect(offsets(180)).toEqual([[-90, -60], [90, -60], [90, 60], [-90, 60]])
  })
  it('gives the sky position of each corner', () => {
    const [topEast] = frameCorners(equator, FRAME, 0)
    expect(topEast?.ra).toBeCloseTo(101.5, 2)
    expect(topEast?.dec).toBeCloseTo(1, 2)
  })
  it('holds near the pole, where right ascension runs together', () => {
    const center = { ra: 10, dec: 89.5 }
    const corners = frameCorners(center, FRAME, 30)
    const half = Math.atan((Math.hypot(90, 60) / 60) * (Math.PI / 180)) * (180 / Math.PI)
    for (const corner of corners) {
      expect(apart(center, corner)).toBeCloseTo(half, 6)
      expect(corner.dec).toBeLessThanOrEqual(90)
      expect(corner.ra).toBeGreaterThanOrEqual(0)
      expect(corner.ra).toBeLessThan(360)
    }
  })
})

describe('normalizeAngle', () => {
  it.each([
    [0, 0],
    [90, 90],
    [180, 0],
    [250, 70],
    [-30, 150],
    [359.6, 180 - 0.4],
  ])('frames %s° as %s°', (angle, same) => {
    expect(normalizeAngle(angle)).toBeCloseTo(same, 6)
  })
})

describe('suggestedAngle', () => {
  it('turns the long side of a wide frame along the long side of the target', () => {
    expect(suggestedAngle({ sizeArcmin: [190, 60], angleDeg: 35 }, FRAME)).toBe(125)
    expect(suggestedAngle({ sizeArcmin: [190, 60], angleDeg: 90 }, FRAME)).toBe(0)
  })
  it('allows for a tall frame', () => {
    expect(suggestedAngle({ sizeArcmin: [190, 60], angleDeg: 35 }, [120, 180])).toBe(35)
  })
  it('has nothing to suggest for a round target', () => {
    expect(suggestedAngle({ sizeArcmin: [20, 20], angleDeg: 35 }, FRAME)).toBeNull()
  })
  it('has nothing to suggest with no angle on record', () => {
    expect(suggestedAngle({ sizeArcmin: [190, 60] }, FRAME)).toBeNull()
  })
})
