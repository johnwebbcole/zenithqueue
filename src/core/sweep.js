/**
 * From the skyline in each camera frame to a tree line (D-46): which way each pixel looks, how wide
 * the camera sees, and one height for each degree of a turn on the spot.
 *
 * What is still wrong in the result, however good the skyline:
 *
 * - Field of view. An error of 3% in `focal` moves a point 10° from the middle of the picture by
 *   0.3°, and one at the middle not at all. So only the middle columns are used, and it helps to keep
 *   the skyline near the middle line.
 * - Lens distortion. Phones correct most of it. What is left has not been measured.
 * - Timing. A frame and a sensor reading aren't taken at the same instant. At 10° a second, a gap of
 *   100 ms is 1° of direction. The gap on real phones isn't known.
 * - Thin branches. Where the line runs through them is a choice, `SOLID_SHARE` in skyline.js.
 */
import { simplify } from './horizon.js'
import { clampAlt, directionOf, wrap360 } from './trace.js'

/** @typedef {import('./horizon.js').HorizonPoint} HorizonPoint */
/** @typedef {import('./trace.js').Matrix} Matrix */
/** @typedef {{ height: number, row: number }} TiltSample  the camera's height above the horizon in degrees, and the skyline's row in the middle column */

/** The least tilt, in degrees, that measures the field of view. */
export const FOCAL_MIN_RANGE = 8
/** The most that the skyline's height may still vary over it, in degrees. */
export const FOCAL_MAX_SPREAD = 0.5
/** The fewest samples that make a point. */
export const MIN_SAMPLES = 3
/** How far thinning the line may move it, in degrees. */
const LINE_TOLERANCE = 0.25
/** Fields of view looked for down the frame, in degrees: from a long lens to the widest. */
const VIEWS = { least: 10, most: 130 }

const RAD = Math.PI / 180

/**
 * A phone's matrix with x and y along the frame's columns and rows instead of the phone's sides.
 * Browsers deliver video upright for the screen as it is turned, so in landscape a frame's rows run
 * along the long side of the phone while its sensors still measure from the short one.
 * @param {Matrix} m
 * @param {number} screenAngle  `screen.orientation.angle`: 0 in portrait, 90 with the phone's top to
 *   the left, 270 with it to the right
 * @returns {Matrix} the same camera direction
 */
export function frameMatrix(m, screenAngle) {
  const [c, s] = [Math.cos(screenAngle * RAD), Math.sin(screenAngle * RAD)]
  return [
    m[0] * c - m[1] * s, m[0] * s + m[1] * c, m[2],
    m[3] * c - m[4] * s, m[3] * s + m[4] * c, m[5],
    m[6] * c - m[7] * s, m[6] * s + m[7] * c, m[8],
  ]
}

/**
 * The direction one point of a frame looks in.
 * @param {Matrix} matrix  the frame's, from `frameMatrix`
 * @param {number} focal  in pixels of this frame
 * @param {number} x  from the left edge, so the middle of the first column is 0.5
 * @param {number} y  from the top edge
 * @param {number} width
 * @param {number} height
 * @returns {{ heading: number | null, height: number }} heading from the matrix's north, null within
 *   3° of straight up or down
 */
export function pixelAim(matrix, focal, x, y, width, height) {
  const [right, up] = [x - width / 2, height / 2 - y]
  const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = matrix
  return directionOf(
    m0 * right + m1 * up - m2 * focal,
    m3 * right + m4 * up - m5 * focal,
    m6 * right + m7 * up - m8 * focal,
  )
}

/**
 * Measure the field of view from a tilt up and down at one spot of skyline. Its true height doesn't
 * change, so the right `focal` is the one that makes it come out the same all the way. Heights come
 * from gravity, so this needs no compass.
 * @param {TiltSample[]} samples  rows at or past the top or bottom of the frame are left out
 * @param {number} frameHeight  in pixels
 * @returns {{ focal: number, spread: number, range: number } | null} `spread` is the standard
 *   deviation left over and `range` how far the phone was tilted, both in degrees. Accept it from
 *   `FOCAL_MIN_RANGE` up and to `FOCAL_MAX_SPREAD`. Null for fewer than 3 samples.
 */
export function fitFocal(samples, frameHeight) {
  const used = samples.filter(({ row }) => row > 0 && row < frameHeight)
  if (used.length < 3) return null
  const spreadFor = (/** @type {number} */ view) => {
    const focal = frameHeight / 2 / Math.tan((view / 2) * RAD)
    const heights = used.map(({ height, row }) => height + Math.atan((frameHeight / 2 - row) / focal) / RAD)
    const mean = heights.reduce((sum, h) => sum + h, 0) / heights.length
    return { focal, spread: Math.sqrt(heights.reduce((sum, h) => sum + (h - mean) ** 2, 0) / heights.length) }
  }
  let view = VIEWS.least
  for (let v = VIEWS.least; v <= VIEWS.most; v++) if (spreadFor(v).spread < spreadFor(view).spread) view = v
  for (let step = 0.5; step > 1e-4; step /= 2) {
    for (const v of [view - step, view + step]) if (spreadFor(v).spread < spreadFor(view).spread) view = v
  }
  const heights = used.map(({ height }) => height)
  return { ...spreadFor(view), range: Math.max(...heights) - Math.min(...heights) }
}

/**
 * The skyline's directions in one frame, near its middle.
 * @param {(number | null)[]} rows  from `findSkyline`
 * @param {Matrix} matrix  the frame's, from `frameMatrix`
 * @param {number} focal
 * @param {{ width: number, height: number }} frame
 * @param {{ halfWidthDeg?: number }} [options]  how far from the middle to go
 * @returns {HorizonPoint[]} from the matrix's north. A column with no sky, or nothing but sky, only
 *   says the skyline is somewhere out of the picture, so it gives none.
 */
export function skylineSamples(rows, matrix, focal, { width, height }, { halfWidthDeg = 5 } = {}) {
  const reach = focal * Math.tan(halfWidthDeg * RAD)
  return rows.flatMap((row, column) => {
    const x = column + 0.5
    if (row === null || row <= 0 || row >= height || Math.abs(x - width / 2) > reach) return []
    const aim = pixelAim(matrix, focal, x, row, width, height)
    return aim.heading === null ? [] : [{ az: aim.heading, alt: aim.height }]
  })
}

/**
 * One point for each whole degree of direction with enough samples, at their median height, so that
 * the odd wrong frame changes nothing.
 * @param {HorizonPoint[]} samples
 * @returns {HorizonPoint[]} sorted by direction. Use this one to see what a sweep has covered:
 *   `sweepToPoints` drops points along a level stretch, which leaves gaps that aren't.
 */
export function sweepLine(samples) {
  /** @type {Map<number, number[]>} */
  const byDegree = new Map()
  for (const { az, alt } of samples) {
    const degree = wrap360(Math.round(az))
    byDegree.set(degree, [...(byDegree.get(degree) ?? []), alt])
  }
  return [...byDegree]
    .filter(([, alts]) => alts.length >= MIN_SAMPLES)
    .map(([az, alts]) => {
      const sorted = alts.toSorted((a, b) => a - b)
      const half = sorted.length / 2
      return { az, alt: clampAlt(((sorted[Math.ceil(half) - 1] ?? 0) + (sorted[Math.floor(half)] ?? 0)) / 2) }
    })
    .sort((a, b) => a.az - b.az)
}

/**
 * @param {HorizonPoint[]} samples  from any number of frames
 * @returns {HorizonPoint[]} a tree line at the true height, with no margin (D-13), and no more points
 *   than it needs
 */
export const sweepToPoints = (samples) => simplify(sweepLine(samples), LINE_TOLERANCE)
