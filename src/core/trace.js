/**
 * Which way a phone's rear camera points, and how a tree line is made from that (D-46).
 *
 * Axes. Phone: x to the right of the screen, y to its top, z out of the screen toward you. Earth:
 * x east, y north, z up. The W3C angles alpha, beta and gamma turn one into the other:
 * R = Rz(alpha) Rx(beta) Ry(gamma), and R times a phone vector is the earth vector.
 *
 * Everything is worked out from R, never from alpha, beta or gamma alone. Those jump when the phone
 * is upright, which is how it is held to trace, and R does not.
 *
 * Headings are measured from the phone's own north, taken as magnetic. Nothing here corrects that.
 */
import { wrap360 } from './horizon.js'

export { wrap360 }

/** @typedef {import('./horizon.js').HorizonPoint} HorizonPoint */
/**
 * R, row by row: east, north, up.
 * @typedef {[
 *   xEast: number, yEast: number, zEast: number,
 *   xNorth: number, yNorth: number, zNorth: number,
 *   xUp: number, yUp: number, zUp: number,
 * ]} Matrix
 */
/** @typedef {{ az: number, alt: number, t: number }} Tap  t in milliseconds */

// What a real phone may prove wrong is here, together. None of it has been tried on one.

/** Finding north: how far the screen may lean from facing straight up. */
const FLAT_DEG = 45
/** Finding north: how long the phone must be held so. */
const LEARN_MS = 1000
/** Finding north: how far apart the differences from the compass may be in that time. */
const AGREE_DEG = 15
/** Finding north: the fastest turn, in degrees a second. A compass lags behind the gyroscope. */
const MAX_TURN_RATE = 15
/** Finding north: how long a stretch of readings that speed is measured over. */
const TURN_WINDOW_MS = 300
/** Finding north: a break in the readings this long forgets it. */
const GAP_MS = 1000
/**
 * How long plain readings are held back in case absolute ones come, so that a phone which has north
 * isn't first said to have none.
 */
export const ABSOLUTE_WAIT_MS = 1000
/** How long a stretch of readings is averaged for one tap. */
const STEADY_MS = 300
/** This close to straight up or down, a direction has no useful heading. */
const NO_HEADING_DEG = 3

/** The fewest taps that make a tree line. */
export const MIN_TAPS = 3
/** A tap this close to an earlier one corrects it. */
export const MERGE_DEG = 1
/** A correction larger than this either way probably came from the wrong star. */
export const LARGE_SHIFT = { az: 30, alt: 5 }
/** The most a phone on a tripod may lean and still count as level. */
export const LEVEL_DEG = 1
/** Drift over a sweep, in degrees: not worth a mention up to `ignore`, and too much past `most`. */
export const SWEEP_DRIFT = { ignore: 1, most: 10 }

const RAD = Math.PI / 180

/**
 * @param {number} a
 * @param {number} b
 * @returns {number} a minus b the short way round, from -180 to 180
 */
export const turnBetween = (a, b) => wrap360(a - b + 180) - 180

/**
 * @param {number[]} angles
 * @returns {number} their mean, correct across north
 */
export function meanAngle(angles) {
  const x = angles.reduce((sum, a) => sum + Math.cos(a * RAD), 0)
  const y = angles.reduce((sum, a) => sum + Math.sin(a * RAD), 0)
  return wrap360(Math.atan2(y, x) / RAD)
}

/**
 * @param {number[]} headings  in the order they were read
 * @returns {number | null} the widest swing between them in degrees, correct across north. Null for
 *   fewer than two.
 */
export function headingSwing(headings) {
  if (headings.length < 2) return null
  let at = 0
  let low = 0
  let high = 0
  headings.forEach((heading, i) => {
    at += turnBetween(heading, headings[i - 1] ?? heading)
    low = Math.min(low, at)
    high = Math.max(high, at)
  })
  return high - low
}

/**
 * @param {number} alpha  degrees, as are the others
 * @param {number} beta
 * @param {number} gamma
 * @returns {Matrix}
 */
export function rotationMatrix(alpha, beta, gamma) {
  const [cA, sA] = [Math.cos(alpha * RAD), Math.sin(alpha * RAD)]
  const [cB, sB] = [Math.cos(beta * RAD), Math.sin(beta * RAD)]
  const [cG, sG] = [Math.cos(gamma * RAD), Math.sin(gamma * RAD)]
  return [
    cA * cG - sA * sB * sG, -sA * cB, cA * sG + sA * sB * cG,
    sA * cG + cA * sB * sG, cA * cB, sA * sG - cA * sB * cG,
    -cB * sG, sB, cB * cG,
  ]
}

/**
 * @param {Matrix} m
 * @param {number} deg
 * @returns {Matrix} the same tilt, with every heading `deg` further clockwise
 */
export function turnMatrix(m, deg) {
  const [c, s] = [Math.cos(deg * RAD), Math.sin(deg * RAD)]
  return [
    m[0] * c + m[3] * s, m[1] * c + m[4] * s, m[2] * c + m[5] * s,
    m[3] * c - m[0] * s, m[4] * c - m[1] * s, m[5] * c - m[2] * s,
    m[6], m[7], m[8],
  ]
}

/**
 * @param {Matrix} a
 * @param {Matrix} b
 * @returns {number} the angle between two ways of holding the phone, in degrees: any turn, tilt or roll
 */
export function angleBetween(a, b) {
  const trace = a.reduce((sum, v, i) => sum + v * (b[i] ?? 0), 0)
  return Math.acos(Math.min(1, Math.max(-1, (trace - 1) / 2))) / RAD
}

/**
 * @param {number} east
 * @param {number} north
 * @returns {number | null} null when too little of the direction is level to give a heading
 */
const azimuth = (east, north) =>
  Math.hypot(east, north) < Math.sin(NO_HEADING_DEG * RAD) ? null : wrap360(Math.atan2(east, north) / RAD)

/**
 * @param {number} east  of any length, as are the others
 * @param {number} north
 * @param {number} up
 * @returns {{ heading: number | null, height: number }} heading clockwise from north, null within 3°
 *   of straight up or down, and height above the horizon
 */
export function directionOf(east, north, up) {
  const length = Math.hypot(east, north, up)
  return { heading: azimuth(east / length, north / length), height: Math.asin(up / length) / RAD }
}

/**
 * Where the rear camera points. It looks along the phone's -z axis, in portrait and in landscape.
 * @param {Matrix} m
 * @returns {{ heading: number | null, height: number }} heading clockwise from the matrix's north,
 *   null within 3° of straight up or down, and height above the horizon
 */
export function cameraDirection(m) {
  return directionOf(-m[2], -m[5], -m[8])
}

/**
 * @param {Matrix} m
 * @returns {number | null} the heading of the phone's top edge, which is what a compass reads
 */
export const topHeading = (m) => azimuth(m[1], m[4])

/**
 * How far the phone is turned about the camera's axis.
 * @param {Matrix} m
 * @returns {number | null} 0 is upright portrait, and positive is clockwise as you look at the
 *   screen. Null when the phone lies flat, where it means nothing.
 */
export function cameraRoll(m) {
  const [x, y] = [m[6], m[7]]
  return Math.hypot(x, y) < Math.sin(NO_HEADING_DEG * RAD) ? null : Math.atan2(-x, y) / RAD
}

/**
 * Ties an iPhone's alpha to its compass. From WebKit's source, alpha starts from an arbitrary zero
 * each time the sensors start, and webkitCompassHeading is the heading of the phone's top edge. That
 * means something with the phone fairly flat and nothing with it upright, where the top edge points
 * at the sky. So the difference is learned only while the phone is fairly flat and hardly turning,
 * and held while it is raised.
 */
export class NorthFinder {
  /** @type {number | null} degrees to add to a heading taken from alpha, once known */
  offset = null
  /** @type {{ t: number, offset: number }[]} */
  #samples = []
  /** @type {{ t: number, top: number }[]} */
  #recent = []
  /** @type {number | null} */
  #last = null

  /** Forget north. Alpha's zero may have moved after any break. */
  reset() {
    this.offset = null
    this.#samples = []
    this.#recent = []
    this.#last = null
  }

  /**
   * @param {{ matrix: Matrix, compass: number, accuracy: number, t: number }} reading  t in
   *   milliseconds. WebKit gives an accuracy of -1 when its compass has no reading.
   * @returns {number | null} the offset, or null until north is known
   */
  update({ matrix, compass, accuracy, t }) {
    if (this.#last !== null && t - this.#last > GAP_MS) this.reset()
    this.#last = t
    const top = topHeading(matrix)
    const flat = matrix[8] > Math.cos(FLAT_DEG * RAD)
    if (!flat || top === null || !Number.isFinite(compass) || !(accuracy >= 0)) {
      this.#samples = []
      this.#recent = []
      return this.offset
    }
    this.#recent = [...this.#recent.filter((r) => t - r.t <= TURN_WINDOW_MS), { t, top }]
    const first = this.#recent[0] ?? { t, top }
    if (Math.abs(turnBetween(top, first.top)) > (MAX_TURN_RATE * (t - first.t)) / 1000) {
      this.#samples = []
      return this.offset
    }
    // A little more than the time needed, so that readings a while apart still span it.
    this.#samples = [...this.#samples.filter((s) => t - s.t <= LEARN_MS * 1.5), { t, offset: wrap360(compass - top) }]
    if (t - (this.#samples[0]?.t ?? t) >= LEARN_MS) {
      const offsets = this.#samples.map((s) => s.offset)
      if ((headingSwing(offsets) ?? 0) < AGREE_DEG) this.offset = meanAngle(offsets)
    }
    return this.offset
  }
}

/**
 * The mean of the latest readings, so that one tap isn't one noisy sample.
 * @param {{ t: number, heading: number | null, height: number }[]} readings  oldest first
 * @param {number} [windowMs]  how far back from the last one to go
 * @returns {{ heading: number, height: number } | null} null when any of them has no heading
 */
export function steadyAim(readings, windowMs = STEADY_MS) {
  const end = readings.at(-1)?.t ?? 0
  const latest = readings.filter((r) => end - r.t <= windowMs)
  const headings = latest.map((r) => r.heading).filter((h) => h !== null)
  if (!headings.length || headings.length < latest.length) return null
  return { heading: meanAngle(headings), height: latest.reduce((sum, r) => sum + r.height, 0) / latest.length }
}

/** From the horizon to straight up, which is what a tree line holds. */
export const clampAlt = (/** @type {number} */ alt) => Math.min(90, Math.max(0, alt))

/**
 * @param {Tap[]} taps  in any order
 * @returns {HorizonPoint[]} sorted by direction, at the height tapped, with no margin (D-13)
 */
export function tapsToPoints(taps) {
  /** @type {HorizonPoint[]} */
  let points = []
  for (const tap of taps.toSorted((a, b) => a.t - b.t)) {
    points = points.filter((point) => Math.abs(turnBetween(point.az, tap.az)) > MERGE_DEG)
    points.push({ az: wrap360(tap.az), alt: clampAlt(tap.alt) })
  }
  return points.sort((a, b) => a.az - b.az)
}

/**
 * Where the line runs straight for want of a point.
 * @param {HorizonPoint[]} points  sorted by direction
 * @param {number} [gapDeg]
 * @returns {{ from: number, to: number }[]} clockwise stretches longer than `gapDeg`. The same
 *   direction at both ends is the whole circle.
 */
export function coverageGaps(points, gapDeg = 30) {
  if (!points.length) return [{ from: 0, to: 0 }]
  return points
    .map((point, i) => ({ from: point.az, to: (points[i + 1] ?? points[0] ?? point).az }))
    .filter(({ from, to }, i) => (wrap360(to - from) || (i === points.length - 1 ? 360 : 0)) > gapDeg)
}

/**
 * How far a trace is off, from something whose place is known.
 * @param {{ az: number, alt: number }} measured  where the phone had it
 * @param {{ az: number, alt: number }} actual  where it is
 * @returns {{ az: number, alt: number }} what to add to the trace
 */
export const shiftBetween = (measured, actual) => ({
  az: turnBetween(actual.az, measured.az),
  alt: actual.alt - measured.alt,
})

/**
 * @param {HorizonPoint[]} points
 * @param {{ az: number, alt: number }} shift
 * @returns {HorizonPoint[]} the whole line turned and raised, sorted by direction
 */
export function shiftPoints(points, shift) {
  return points
    .map(({ az, alt }) => ({ az: wrap360(az + shift.az), alt: clampAlt(alt + shift.alt) }))
    .sort((a, b) => a.az - b.az)
}

/**
 * @param {{ az: number, alt: number }} shift
 * @returns {boolean} whether to ask if that was the right star
 */
export const isLargeShift = ({ az, alt }) => Math.abs(az) > LARGE_SHIFT.az || Math.abs(alt) > LARGE_SHIFT.alt

/**
 * How a phone clamped to a tripod sits, in portrait or landscape.
 * @param {Matrix} m
 * @returns {{ roll: number, height: number, level: boolean } | null} roll is from the nearest
 *   quarter turn. Null when the phone lies flat.
 */
export function levelOf(m) {
  const turned = cameraRoll(m)
  if (turned === null) return null
  const roll = turned - 90 * Math.round(turned / 90)
  return { roll, height: cameraDirection(m).height, level: Math.abs(roll) <= LEVEL_DEG }
}

/**
 * @param {number} heading
 * @returns {number} degrees to turn to face north, from -180 to 180. Negative is to the left.
 */
export const turnToNorth = (heading) => turnBetween(0, heading)

/**
 * Take a compass's drift back out of a sweep that ended where it began. It is shared out evenly over
 * the time taken, which is a guess at how it built up.
 * @template {{ az: number, t: number }} T
 * @param {T[]} samples
 * @param {number} start  when the sweep began, in milliseconds
 * @param {number} end  when it was back there
 * @param {number} drift  degrees the heading at the end is ahead of the one at the start
 * @returns {T[]}
 */
export function closeSweep(samples, start, end, drift) {
  const share = (/** @type {number} */ t) => (end > start ? Math.min(1, Math.max(0, (t - start) / (end - start))) : 0)
  return samples.map((sample) => ({ ...sample, az: wrap360(sample.az - drift * share(sample.t)) }))
}
