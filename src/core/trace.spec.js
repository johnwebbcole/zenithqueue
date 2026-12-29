import { describe, expect, test } from 'vitest'
import {
  LARGE_SHIFT,
  LEVEL_DEG,
  MERGE_DEG,
  MIN_TAPS,
  NorthFinder,
  SWEEP_DRIFT,
  angleBetween,
  cameraDirection,
  cameraRoll,
  closeSweep,
  coverageGaps,
  headingSwing,
  isLargeShift,
  levelOf,
  meanAngle,
  rotationMatrix,
  shiftBetween,
  shiftPoints,
  steadyAim,
  tapsToPoints,
  topHeading,
  turnBetween,
  turnMatrix,
  turnToNorth,
  wrap360,
} from './trace.js'

/** @typedef {import('./trace.js').Matrix} Matrix */
/** @typedef {[x: number, y: number, z: number]} Vector */

const RAD = Math.PI / 180

/** Compares angles the short way round, so 359.9999999 is near 0. */
function near(/** @type {number | null | undefined} */ actual, /** @type {number} */ expected, within = 1e-6) {
  expect(actual).toEqual(expect.any(Number))
  expect(Math.abs(turnBetween(Number(actual), expected)), `${actual} is not near ${expected}`).toBeLessThan(within)
}

/**
 * The matrix for a camera direction, laid out with plain vectors rather than the angles under test:
 * camera forward f, its screen-up u and right r.
 * @returns {Matrix}
 */
function pose(/** @type {number} */ heading, /** @type {number} */ height, roll = 0) {
  const [h, e, k] = [heading * RAD, height * RAD, roll * RAD]
  /** @type {Vector} */
  const f = [Math.sin(h) * Math.cos(e), Math.cos(h) * Math.cos(e), Math.sin(e)]
  /** @type {Vector} */
  const r0 = [Math.cos(h), -Math.sin(h), 0]
  /** @type {Vector} */
  const u0 = [-Math.sin(h) * Math.sin(e), -Math.cos(h) * Math.sin(e), Math.cos(e)]
  // Clockwise as seen on the screen: the top edge leans to the right.
  const mix = (/** @type {Vector} */ a, /** @type {number} */ s, /** @type {Vector} */ b, /** @type {number} */ t) =>
    /** @type {Vector} */ ([a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t])
  const u = mix(u0, Math.cos(k), r0, Math.sin(k))
  const r = mix(r0, Math.cos(k), u0, -Math.sin(k))
  return [r[0], u[0], -f[0], r[1], u[1], -f[1], r[2], u[2], -f[2]]
}

/**
 * The W3C angles a phone reports for a matrix, the way WebKit works them out. Exactly upright, alpha
 * and gamma are one and the same turn, so only their sum can be given.
 * @returns {[alpha: number, beta: number, gamma: number]}
 */
function angles(/** @type {Matrix} */ m) {
  if (Math.hypot(m[1], m[4]) < 1e-9) return [Math.atan2(m[3], m[0]) / RAD, m[7] * 90, 0]
  if (m[8] >= 0) return [Math.atan2(-m[1], m[4]) / RAD, Math.asin(m[7]) / RAD, Math.atan2(-m[6], m[8]) / RAD]
  let beta = -Math.asin(m[7])
  beta += beta >= 0 ? -Math.PI : Math.PI
  return [Math.atan2(m[1], -m[4]) / RAD, beta / RAD, Math.atan2(m[6], -m[8]) / RAD]
}

test('angleBetween is the turn, the tilt or the roll', () => {
  expect(angleBetween(rotationMatrix(10, 90, 0), rotationMatrix(355, 90, 0))).toBeCloseTo(15, 6)
  expect(angleBetween(rotationMatrix(10, 80, 0), rotationMatrix(10, 92, 0))).toBeCloseTo(12, 6)
  expect(angleBetween(rotationMatrix(10, 80, 5), rotationMatrix(10, 80, 5))).toBeCloseTo(0, 5)
})

describe('angles', () => {
  test('wrap, and go the short way round', () => {
    expect(wrap360(-10)).toBe(350)
    expect(wrap360(720)).toBe(0)
    expect(turnBetween(1, 359)).toBe(2)
    expect(turnBetween(359, 1)).toBe(-2)
  })

  test('swing and mean are right across north', () => {
    near(headingSwing([359, 1, 0, 358]), 3)
    expect(headingSwing([5])).toBeNull()
    expect(headingSwing(Array.from({ length: 37 }, (_, i) => wrap360(i * 10)))).toBeCloseTo(360, 6)
    near(meanAngle([350, 10]), 0)
    near(meanAngle([358, 2]), 0)
  })
})

describe('where the camera points', () => {
  test('upright facing north: level, no roll', () => {
    const matrix = rotationMatrix(0, 90, 0)
    near(cameraDirection(matrix).heading, 0)
    near(cameraDirection(matrix).height, 0)
    near(cameraRoll(matrix), 0)
  })

  test('alpha runs counterclockwise: upright with alpha 90 faces west', () => {
    near(cameraDirection(rotationMatrix(90, 90, 0)).heading, 270)
  })

  test('tilted back past upright, it is above the horizon and keeps its heading', () => {
    const { heading, height } = cameraDirection(rotationMatrix(0, 120, 0))
    near(height, 30)
    near(heading, 0)
  })

  test('flat on a table, screen up: straight down, with no heading and no roll', () => {
    const matrix = rotationMatrix(40, 0, 0)
    expect(cameraDirection(matrix).heading).toBeNull()
    near(cameraDirection(matrix).height, -90)
    expect(cameraRoll(matrix)).toBeNull()
    near(topHeading(matrix), 320)
  })

  test('straight up has no heading, and neither has anything within 3° of it', () => {
    expect(cameraDirection(rotationMatrix(0, 180, 0))).toEqual({ heading: null, height: 90 })
    expect(cameraDirection(pose(50, 87.1)).heading).toBeNull()
    near(cameraDirection(pose(50, 86.9)).heading, 50)
  })

  test.each([0, 90, 180, 270, 359.5])('heading %s comes back out of the angles a phone reports', (heading) => {
    for (const height of [-30, 0, 45, 80]) {
      for (const roll of [0, 90, -90]) {
        const matrix = rotationMatrix(...angles(pose(heading, height, roll)))
        near(cameraDirection(matrix).heading, heading)
        near(cameraDirection(matrix).height, height)
        near(cameraRoll(matrix), roll)
      }
    }
  })

  test('every direction, height and roll comes back out of the angles a phone reports', () => {
    for (let heading = 0; heading < 360; heading += 15) {
      for (const height of [-80, -60, -30, -1, 0.001, 1, 30, 60, 80]) {
        for (const roll of [-170, -90, -30, 0, 10, 90, 135]) {
          const matrix = rotationMatrix(...angles(pose(heading, height, roll)))
          near(cameraDirection(matrix).heading, heading, 1e-3)
          near(cameraDirection(matrix).height, height, 1e-3)
          near(cameraRoll(matrix), roll, 1e-3)
        }
      }
    }
  })

  test('raising the phone through upright gives no jump, though alpha and gamma flip', () => {
    const steps = Array.from({ length: 261 }, (_, i) => angles(pose(10, -60 + i / 2, 5)))
    for (const step of steps) near(cameraDirection(rotationMatrix(...step)).heading, 10, 0.01)
    const jumps = steps.slice(1).map(([alpha], i) => Math.abs(turnBetween(alpha, steps[i]?.[0] ?? NaN)))
    expect(Math.max(...jumps), 'the test must cover the flip').toBeGreaterThan(90)
  })

  test('a slow turn across north, upright, wraps cleanly', () => {
    for (let h = 340; h <= 380; h++) near(cameraDirection(rotationMatrix(...angles(pose(h, 5)))).heading, h)
  })

  test('turning a matrix turns its headings, and leaves height and roll alone', () => {
    const turned = turnMatrix(pose(350, 25, 12), 30)
    near(cameraDirection(turned).heading, 20)
    near(cameraDirection(turned).height, 25)
    near(cameraRoll(turned), 12)
    near(topHeading(turnMatrix(rotationMatrix(40, 0, 0), 30)), 350)
  })
})

/**
 * Feed a finder as an iPhone would: alpha has its own zero, and the compass reads the top edge.
 * @param {NorthFinder} finder
 * @param {{ from: [heading: number, height: number], to?: [heading: number, height: number], start?: number,
 *   ms: number, zero: number, compass?: number, accuracy?: number }} how
 */
function feed(finder, { from, to = from, start = 0, ms, zero, compass, accuracy = 10 }) {
  /** @type {number | null} */
  let offset = null
  /** @type {number | null} */
  let heading = null
  for (let i = 0; i <= ms / 20; i++) {
    const share = i / (ms / 20)
    const at = pose(from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share)
    const [alpha, beta, gamma] = angles(at)
    const matrix = rotationMatrix(alpha + zero, beta, gamma)
    offset = finder.update({ matrix, compass: compass ?? topHeading(at) ?? 0, accuracy, t: start + i * 20 })
    heading = cameraDirection(matrix).heading
  }
  return { offset, heading: offset === null || heading === null ? null : wrap360(heading + offset) }
}

describe('finding north on an iPhone', () => {
  test('learned nearly flat, then held while the phone is raised and turned', () => {
    const finder = new NorthFinder()
    near(feed(finder, { from: [350, -70], ms: 1500, zero: 123 }).heading, 350, 0.01)
    near(feed(finder, { from: [350, -70], to: [350, 20], start: 1520, ms: 1000, zero: 123 }).heading, 350, 0.01)
    // Upright, the compass is given a wrong value. It must be ignored.
    const raised = feed(finder, { from: [350, 20], to: [380, 60], start: 2540, ms: 3000, zero: 123, compass: 200 })
    near(raised.heading, 20, 0.01)
  })

  test('takes a full second', () => {
    expect(feed(new NorthFinder(), { from: [350, -70], ms: 980, zero: 123 }).offset).toBeNull()
    expect(feed(new NorthFinder(), { from: [350, -70], ms: 1000, zero: 123 }).offset).not.toBeNull()
  })

  test('no heading is claimed before north is known', () => {
    expect(feed(new NorthFinder(), { from: [10, 0], ms: 3000, zero: 50 }).offset).toBeNull()
  })

  test('accuracy -1 means no compass, so its 0 is not taken as north', () => {
    const none = { compass: 0, accuracy: -1 }
    expect(feed(new NorthFinder(), { from: [90, -80], ms: 3000, zero: 50, ...none }).offset).toBeNull()
  })

  test('a gap in the readings forgets north, because alpha may start again elsewhere', () => {
    const finder = new NorthFinder()
    feed(finder, { from: [90, -80], ms: 1500, zero: 50 })
    expect(feed(finder, { from: [90, 0], start: 3000, ms: 500, zero: 200 }).offset).toBeNull()
    near(feed(finder, { from: [90, -80], start: 3520, ms: 1500, zero: 200 }).heading, 90, 0.01)
  })

  test('a fast turn does not teach it a lagging compass', () => {
    expect(feed(new NorthFinder(), { from: [0, -80], to: [90, -80], ms: 2000, zero: 0 }).offset).toBeNull()
  })

  test('a compass that disagrees with itself teaches it nothing', () => {
    const finder = new NorthFinder()
    const matrix = rotationMatrix(0, 10, 0)
    for (let i = 0; i < 100; i++) {
      expect(finder.update({ matrix, compass: i % 2 ? 40 : 20, accuracy: 10, t: i * 20 })).toBeNull()
    }
  })

  test('differences either side of north average to north, not south', () => {
    const finder = new NorthFinder()
    const matrix = rotationMatrix(0, 10, 0)
    for (let i = 0; i < 100; i++) finder.update({ matrix, compass: i % 2 ? 358 : 2, accuracy: 10, t: i * 20 })
    near(finder.offset, 0, 0.1)
  })
})

describe('steadyAim', () => {
  const reading = (/** @type {number} */ t, /** @type {number | null} */ heading, height = 20) => ({ t, heading, height })

  test('averages the last readings, across north, and leaves out older ones', () => {
    const aim = steadyAim([reading(0, 90, 80), reading(200, 358, 20), reading(300, 0, 21), reading(400, 2, 22)])
    near(aim?.heading, 0)
    expect(aim?.height).toBeCloseTo(21, 6)
  })
  test('is null with no readings, or when one of them has no heading', () => {
    expect(steadyAim([])).toBeNull()
    expect(steadyAim([reading(0, 5), reading(100, null), reading(200, 5)])).toBeNull()
    expect(steadyAim([reading(0, null), reading(400, 5)])).toEqual({ heading: expect.closeTo(5, 6), height: 20 })
  })
  test('takes another length of time', () => {
    near(steadyAim([reading(0, 10), reading(1000, 20)], 1000)?.heading, 15)
  })
})

describe('tapsToPoints', () => {
  const taps = (/** @type {[az: number, alt: number][]} */ ...list) => list.map(([az, alt], i) => ({ az, alt, t: i * 1000 }))

  test('sorts by direction, wraps directions, and keeps altitudes from 0 to 90', () => {
    expect(tapsToPoints(taps([200, 95], [365, 20], [90, -4]))).toEqual([
      { az: 5, alt: 20 },
      { az: 90, alt: 0 },
      { az: 200, alt: 90 },
    ])
  })
  test('a later tap replaces one within a degree, across north too', () => {
    expect(tapsToPoints(taps([0.3, 10], [180, 5], [359.6, 30]))).toEqual([
      { az: 180, alt: 5 },
      { az: 359.6, alt: 30 },
    ])
    expect(MERGE_DEG).toBe(1)
    expect(tapsToPoints(taps([10, 1], [11.1, 2]))).toHaveLength(2)
  })
  test('goes by when each was made, not by the order given', () => {
    expect(tapsToPoints([{ az: 40, alt: 25, t: 900 }, { az: 40.5, alt: 10, t: 100 }])).toEqual([{ az: 40, alt: 25 }])
  })
  test('one tap can replace two, and leaves the taps alone', () => {
    const given = taps([10, 1], [11.5, 2], [10.8, 3])
    expect(tapsToPoints(given)).toEqual([{ az: expect.closeTo(10.8, 6), alt: 3 }])
    expect(given).toHaveLength(3)
  })
  test('no taps give no points', () => {
    expect(tapsToPoints([])).toEqual([])
    expect(MIN_TAPS).toBe(3)
  })
})

describe('coverageGaps', () => {
  const at = (/** @type {number[]} */ ...azs) => azs.map((az) => ({ az, alt: 20 }))

  test('names the stretch across north', () => {
    expect(coverageGaps(at(10, 30, 50))).toEqual([{ from: 50, to: 10 }])
    expect(coverageGaps(at(80, 190, 300, 350))).toEqual([
      { from: 80, to: 190 },
      { from: 190, to: 300 },
      { from: 300, to: 350 },
      { from: 350, to: 80 },
    ])
  })
  test('finds none in a line all the way round, and 30° is not too far', () => {
    expect(coverageGaps(at(...Array.from({ length: 18 }, (_, i) => i * 20)))).toEqual([])
    expect(coverageGaps(at(...Array.from({ length: 12 }, (_, i) => i * 30)))).toEqual([])
    expect(coverageGaps(at(...Array.from({ length: 12 }, (_, i) => i * 30)), 29)).toHaveLength(12)
  })
  test('one point, or several in one direction, leave the whole circle', () => {
    expect(coverageGaps(at(70))).toEqual([{ from: 70, to: 70 }])
    expect(coverageGaps(at(70, 70))).toEqual([{ from: 70, to: 70 }])
  })
  test('so does no point at all', () => {
    expect(coverageGaps([])).toEqual([{ from: 0, to: 0 }])
  })
})

describe('correcting north on something known', () => {
  test('the shift goes from where it was seen to where it is, across north', () => {
    expect(shiftBetween({ az: 358, alt: 20 }, { az: 3, alt: 20.5 })).toEqual({ az: 5, alt: 0.5 })
    expect(shiftBetween({ az: 3, alt: 20.5 }, { az: 358, alt: 20 })).toEqual({ az: -5, alt: -0.5 })
  })
  test('turning a line keeps it sorted', () => {
    const line = [
      { az: 10, alt: 4 },
      { az: 357, alt: 30 },
    ]
    expect(shiftPoints(line, { az: 5, alt: 0 })).toEqual([
      { az: 2, alt: 30 },
      { az: 15, alt: 4 },
    ])
    expect(shiftPoints(line, { az: 0, alt: -10 })).toEqual([
      { az: 10, alt: 0 },
      { az: 357, alt: 20 },
    ])
    expect(shiftPoints(line, { az: 0, alt: 70 }).map((p) => p.alt)).toEqual([74, 90])
    expect(line[1]).toEqual({ az: 357, alt: 30 })
  })
  test('a shift is large past 30° round or 5° up, either way', () => {
    expect(LARGE_SHIFT).toEqual({ az: 30, alt: 5 })
    expect([{ az: 30, alt: 5 }, { az: -30, alt: -5 }].map(isLargeShift)).toEqual([false, false])
    expect([{ az: -31, alt: 0 }, { az: 0, alt: -5.1 }, { az: 31, alt: 0 }].map(isLargeShift)).toEqual([true, true, true])
  })
})

describe('on a tripod', () => {
  test('upright and landscape both count as level', () => {
    for (const roll of [0, 90, -90, 180]) {
      const level = levelOf(pose(40, 15, roll))
      expect(level).toEqual({ roll: expect.closeTo(0, 6), height: expect.closeTo(15, 6), level: true })
    }
  })
  test('a lean does not, in either', () => {
    expect(LEVEL_DEG).toBe(1)
    expect(levelOf(pose(40, 15, 2))).toMatchObject({ roll: expect.closeTo(2, 6), level: false })
    expect(levelOf(pose(40, 15, 88))).toMatchObject({ roll: expect.closeTo(-2, 6), level: false })
    expect(levelOf(pose(40, 15, 0.9))?.level).toBe(true)
  })
  test('lying flat has no level', () => {
    expect(levelOf(rotationMatrix(40, 0, 0))).toBeNull()
  })
  test('turnToNorth goes the short way, right for positive', () => {
    expect(turnToNorth(350)).toBe(10)
    expect(turnToNorth(20)).toBe(-20)
    expect(turnToNorth(0)).toBe(0)
  })
  test('closing a sweep takes the drift out in proportion to time', () => {
    const samples = [
      { az: 0, alt: 9, t: 1000 },
      { az: 183, alt: 8, t: 2000 },
      { az: 5, alt: 7, t: 3000 },
    ]
    const closed = closeSweep(samples, 1000, 3000, 6)
    expect(closed).toEqual([
      { az: 0, alt: 9, t: 1000 },
      { az: 180, alt: 8, t: 2000 },
      { az: 359, alt: 7, t: 3000 },
    ])
    expect(samples[1]?.az).toBe(183)
    expect(SWEEP_DRIFT).toEqual({ ignore: 1, most: 10 })
  })
  test('samples outside the sweep move by none or all of it, and a sweep of no length by none', () => {
    const at = (/** @type {number} */ t) => [{ az: 100, t }]
    expect(closeSweep(at(0), 1000, 3000, 6)).toEqual([{ az: 100, t: 0 }])
    expect(closeSweep(at(9000), 1000, 3000, 6)).toEqual([{ az: 94, t: 9000 }])
    expect(closeSweep(at(1000), 1000, 1000, 6)).toEqual([{ az: 100, t: 1000 }])
  })
})
