/**
 * The skyline as it is drawn over the live picture while a trace sweeps (D-46).
 *
 * A frame takes a moment to measure, and the phone has turned by then. So the line is kept as
 * directions, and placed again with every sensor reading. It then stays on the trees between frames,
 * and what is drawn is what will be saved.
 */
import { treeAltitude } from './horizon.js'
import { frameMatrix, pixelOf } from './sweep.js'
import { cameraDirection, wrap360 } from './trace.js'
import { missingParts, wholeLine } from './traceSession.js'

/** @typedef {import('./horizon.js').HorizonPoint} HorizonPoint */
/** @typedef {import('./trace.js').Matrix} Matrix */
/** @typedef {import('./traceSession.js').Look} Look */
/** @typedef {import('./traceSession.js').Parts} Parts */
/**
 * SVG path data, in pixels of the frame.
 * @typedef {object} Drawing
 * @property {string} kept  what will be saved
 * @property {string} seen  what the last frame showed where nothing is kept yet
 * @property {{ x: number, y: number }[]} marks
 */

/** Heights are looked up at this many places to a degree, so that a mark between two shows. */
const PER_DEG = 2
/** How far either side of the middle to draw, in degrees. */
const REACH_DEG = 60
/** How much of the frame's size past its edges to draw, so that a line runs off the picture. */
const PAST = 0.2
/** A step between columns of more than this share of the frame's height is an edge, not a slope to draw. */
const JUMP = 0.15

/** The least time from one frame to the next, in milliseconds. A turn at 10° a second needs no more. */
const FRAME_MS = 200

/**
 * How long to leave the phone alone after a frame, so that a slow one never spends more than two
 * thirds of its time on them.
 * @param {number} took  milliseconds the frame took
 * @returns {number} milliseconds
 */
export const restAfter = (took) => Math.max(FRAME_MS - took, took / 2)

/**
 * @param {Parts} parts
 * @returns {(number | null)[]} the line's height at every half degree from north, null where there is
 *   none yet
 */
export function keptHeights(parts) {
  const line = wholeLine(parts)
  const gaps = missingParts(parts)
  return Array.from({ length: 360 * PER_DEG }, (_, i) => {
    const az = i / PER_DEG
    const missing = gaps.some(({ from, to }) => {
      const along = wrap360(az - from)
      return along > 0 && along < (wrap360(to - from) || 360)
    })
    return missing || !line.length ? null : treeAltitude(line, az)
  })
}

/**
 * @param {({ x: number, y: number } | null)[]} places  in order, null for a break
 * @returns {string} lines through each stretch of two or more
 */
function pathThrough(places) {
  let path = ''
  places.forEach((place, i) => {
    if (!place) return
    const [before, after] = [places[i - 1], places[i + 1]]
    if (before || after) path += `${before ? 'L' : 'M'}${place.x.toFixed(1)} ${place.y.toFixed(1)}`
  })
  return path
}

/**
 * The rows of one frame, where it was taken. For before the field of view is known.
 * @param {Look} look
 * @returns {string}
 */
export function drawRows({ rows, height }) {
  const jump = (/** @type {number} */ x) => Math.abs((rows[x] ?? 0) - (rows[x - 1] ?? 0)) > JUMP * height
  return pathThrough(
    rows.flatMap((row, x) => {
      const place = row === null || row <= 0 || row >= height ? null : { x: x + 0.5, y: row }
      return place && x && jump(x) ? [null, place] : [place]
    }),
  )
}

/**
 * Where everything found falls in the picture as the phone is held now.
 * @param {object} now
 * @param {(number | null)[]} now.heights  from `keptHeights`
 * @param {HorizonPoint[]} now.marks
 * @param {Look} now.look
 * @param {Matrix} now.matrix  the phone's, from true north
 * @param {number} now.focal
 * @returns {Drawing}
 */
export function drawFound({ heights, marks, look, matrix, focal }) {
  const { width, height, angle, aims } = look
  const frame = frameMatrix(matrix, angle)
  const place = (/** @type {HorizonPoint} */ direction) => {
    const at = pixelOf(frame, focal, direction, width, height)
    const inside = at && at.x > -PAST * width && at.x < (1 + PAST) * width && at.y > -height && at.y < 2 * height
    return inside ? at : null
  }
  const slot = (/** @type {number} */ az) => Math.round(wrap360(az) * PER_DEG) % heights.length
  const { heading } = cameraDirection(matrix)
  const from = Math.round((heading ?? 0) * PER_DEG) - REACH_DEG * PER_DEG
  const kept = Array.from({ length: heading === null ? 0 : 2 * REACH_DEG * PER_DEG + 1 }, (_, i) => {
    const az = wrap360((from + i) / PER_DEG)
    const alt = heights[slot(az)] ?? null
    return alt === null ? null : place({ az, alt })
  })
  const seen = (aims ?? []).map((aim) => (aim && (heights[slot(aim.az)] ?? null) === null ? place(aim) : null))
  return {
    kept: pathThrough(kept),
    seen: pathThrough(seen),
    marks: marks.map(place).filter((at) => at !== null),
  }
}
