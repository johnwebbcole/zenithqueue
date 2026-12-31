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
 * - Thin branches. Where the line runs through them is a choice, `SOLID_SHARE` and `CROWN` in skyline.js.
 */
import { simplify } from './horizon.js'
import { MERGE_DEG, clampAlt, closeSweep, directionOf, turnBetween, wrap360 } from './trace.js'

/** @typedef {import('./horizon.js').HorizonPoint} HorizonPoint */
/** @typedef {import('./trace.js').Matrix} Matrix */
/** How the picture was tilted in one round of a sweep. @typedef {{ round: number, tilt: number }} Round  in degrees */
/** One sight of the skyline, and when. @typedef {HorizonPoint & { t: number, of?: Round }} Sample  t in milliseconds, and `of` only on a tripod */
/** Samples by the whole degree they are nearest, 0 to 359. @typedef {(readonly Sample[])[]} Found */
/** Marks with the same `run` were made one after another, with nothing found in between. @typedef {import('./trace.js').Tap & { run: number }} Mark */
/** @typedef {{ height: number, row: number }} TiltSample  the camera's height above the horizon in degrees, and the skyline's row in the middle column */

/**
 * One picture's skyline and how the phone was held. Every one given together has the same size.
 * @typedef {{ matrix: Matrix, rows: (number | null)[] }} HeldFrame  the frame's matrix, from `frameMatrix`
 */

/**
 * The least tilt, in degrees, that measures the field of view with a phone on a tripod. With the head
 * locked the skyline can be 20° from the middle of the picture, where an error in it counts, and a head
 * tilts this far easily. Over 8° it came out within 3.5%, 19 times in 20, and over 16° within 1.7%.
 */
export const FOCAL_TRIPOD_RANGE = 15
/** The most that the skyline's height may still vary over it, in degrees. */
export const FOCAL_MAX_SPREAD = 0.5
/** The fewest samples that make a point. */
export const MIN_SAMPLES = 3
/** The most samples kept for one degree. The oldest go first, so sweeping over a stretch again corrects it. */
export const MAX_SAMPLES = 48
/** Two marks of one run, up to this many degrees apart, stand for everything between them. */
export const JOIN_DEG = 30
/** How far thinning the line may move it, in degrees. */
const LINE_TOLERANCE = 0.25
/** About how many columns `fitFocalAcross` uses, over all the frames, so that a long wait costs no more. */
const FIT_COLUMNS = 2400
/** The fewest frames that must have seen a direction for it to count. */
const FIT_SEEN = 4
/** How far off, as a share, a field of view is tried to see how much worse it fits. */
const FIT_OFF = 0.08
/** The most that one column counts as wrong, in degrees, or a limb seen in one picture alone would decide it. */
const FIT_CAP = 1.5
/** Some error is always there, in degrees, or a level skyline would seem to fit one field of view infinitely well. */
const FIT_LEAST = 0.1
/** Fields of view looked for down the frame, in degrees: from a long lens to the widest. */
const VIEWS = { least: 10, most: 130 }
/** The same for a phone in the hand, either way up. A long lens can seem to fit ragged trees, by seeing few of them twice. */
const HAND_VIEWS = { least: 34, most: 106 }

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
 * Where a direction falls in a frame. The reverse of `pixelAim`.
 * @param {Matrix} matrix  the frame's, from `frameMatrix`
 * @param {number} focal  in pixels of this frame
 * @param {HorizonPoint} direction  from the matrix's north
 * @param {number} width
 * @param {number} height
 * @returns {{ x: number, y: number } | null} it can be outside the frame. Null for one more than 80°
 *   from where the camera looks.
 */
export function pixelOf(matrix, focal, { az, alt }, width, height) {
  const level = Math.cos(alt * RAD)
  const [east, north, up] = [level * Math.sin(az * RAD), level * Math.cos(az * RAD), Math.sin(alt * RAD)]
  const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = matrix
  const ahead = -(m2 * east + m5 * north + m8 * up)
  if (ahead < Math.cos(80 * RAD)) return null
  return {
    x: width / 2 + (focal * (m0 * east + m3 * north + m6 * up)) / ahead,
    y: height / 2 - (focal * (m1 * east + m4 * north + m7 * up)) / ahead,
  }
}

/**
 * Measure the field of view from a tilt up and down at one spot of skyline. Its true height doesn't
 * change, so the right `focal` is the one that makes it come out the same all the way. Heights come
 * from gravity, so this needs no compass.
 * @param {TiltSample[]} samples  rows at or past the top or bottom of the frame are left out
 * @param {number} frameHeight  in pixels
 * @returns {{ focal: number, spread: number, range: number } | null} `spread` is the standard
 *   deviation left over and `range` how far the phone was tilted, both in degrees. Accept it from
 *   `FOCAL_TRIPOD_RANGE` up and to `FOCAL_MAX_SPREAD`. Null for fewer than 3 samples.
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
 * Measure the field of view from any pictures of the same skyline, while the phone turns or tilts.
 * A skyline slopes, so its height is compared only with its height in the same direction, to a degree.
 * The right `focal` is the one that makes each direction agree with itself best. Unlike `fitFocal` it
 * needs headings, but only over the few seconds in which these were seen.
 * @param {HeldFrame[]} frames
 * @param {{ width: number, height: number }} frame
 * @returns {{ focal: number, spread: number, rise: number } | null} `rise` is how much worse one 8% off
 *   would fit, as a share of what is left over. Near 0, as for a phone held still, any would do as
 *   well. `spread` is as for `fitFocal`, but says little: the tops of bare trees vary whatever the
 *   lens. Null when no direction was seen often enough, or no phone's lens fits.
 */
export function fitFocalAcross(frames, { width, height }) {
  const step = Math.max(1, Math.round((frames.length * width) / FIT_COLUMNS))
  const spreadAt = (/** @type {number} */ focal) => {
    /** @type {Map<number, { alt: number, frame: number }[]>} */
    const seen = new Map()
    frames.forEach(({ matrix, rows }, i) => {
      for (let column = step >> 1; column < width; column += step) {
        const row = rows[column] ?? null
        if (row === null || row <= 0 || row >= height) continue
        const aim = pixelAim(matrix, focal, column + 0.5, row, width, height)
        if (aim.heading === null) continue
        const degree = wrap360(Math.round(aim.heading))
        const all = seen.get(degree)
        const one = { alt: aim.height, frame: i }
        if (all) all.push(one)
        else seen.set(degree, [one])
      }
    })
    const often = [...seen.values()].filter((all) => new Set(all.map(({ frame }) => frame)).size >= FIT_SEEN)
    // What is wrong by a row is fewer degrees through a longer lens, which would then seem to fit better.
    // So degrees are counted as if through one that sees 70° along the longer side.
    const scale = focal / (0.7 * Math.max(width, height))
    let [sum, count] = [0, 0]
    for (const all of often) {
      const middle = median(all.map(({ alt }) => alt))
      for (const { alt } of all) sum += Math.min(FIT_CAP, Math.abs(alt - middle) * scale) ** 2
      count += all.length
    }
    return count ? Math.sqrt(sum / count) : Infinity
  }
  let view = HAND_VIEWS.least
  let best = { focal: 0, spread: Infinity }
  const consider = (/** @type {number} */ v) => {
    const focal = height / 2 / Math.tan((v / 2) * RAD)
    const spread = spreadAt(focal)
    if (spread < best.spread) [view, best] = [v, { focal, spread }]
  }
  for (let v = HAND_VIEWS.least; v <= HAND_VIEWS.most; v += 4) consider(v)
  for (let by = 2; by > 0.1; by /= 2) for (const v of [view - by, view + by]) consider(v)
  // At either end, the best is somewhere past it.
  if (best.spread === Infinity || view <= HAND_VIEWS.least || view >= HAND_VIEWS.most) return null
  const off = Math.min(spreadAt(best.focal * (1 + FIT_OFF)), spreadAt(best.focal / (1 + FIT_OFF)))
  return { ...best, rise: (off ** 2 + FIT_LEAST ** 2) / (best.spread ** 2 + FIT_LEAST ** 2) - 1 }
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
 * Where the skyline ran off the top or the bottom of a frame, near its middle.
 * @param {(number | null)[]} rows  from `findSkyline`
 * @param {Matrix} matrix  the frame's, from `frameMatrix`
 * @param {number} focal
 * @param {{ width: number, height: number }} frame
 * @param {{ halfWidthDeg?: number }} [options]  as for `skylineSamples`
 * @returns {HorizonPoint[]} a height of 90 for trees above the frame, and 0 for trees below it
 */
export function cutSamples(rows, matrix, focal, { width, height }, { halfWidthDeg = 5 } = {}) {
  const reach = focal * Math.tan(halfWidthDeg * RAD)
  return rows.flatMap((row, column) => {
    const x = column + 0.5
    if (row === null || (row > 0 && row < height) || Math.abs(x - width / 2) > reach) return []
    const { heading } = pixelAim(matrix, focal, x, row, width, height)
    return heading === null ? [] : [{ az: heading, alt: row > 0 ? 0 : 90 }]
  })
}

/** @returns {Found} */
export const nothingFound = () => Array.from({ length: 360 }, () => [])

/**
 * @param {Found} found
 * @param {Sample[]} samples  oldest first
 * @returns {Found} a copy with these added, never holding more than `MAX_SAMPLES` for a degree, of each
 *   round on a tripod
 */
export function addSamples(found, samples) {
  const next = [...found]
  for (const sample of samples) {
    const degree = wrap360(Math.round(sample.az))
    const all = [...(next[degree] ?? []), sample]
    const extra = all.filter(({ of }) => of?.round === sample.of?.round).length - MAX_SAMPLES
    const oldest = extra > 0 ? all.findIndex(({ of }) => of?.round === sample.of?.round) : -1
    next[degree] = oldest < 0 ? all : all.toSpliced(oldest, 1)
  }
  return next
}

/**
 * Take a compass's drift out of what a sweep found. Each sample moves by its own time, so one degree
 * may hold samples from a first and a second round, and each then goes to the degree it belongs to.
 * @param {Found} found
 * @param {number} start  as for `closeSweep`, and so are the others. Samples from before it stay put.
 * @param {number} end
 * @param {number} drift
 * @returns {Found}
 */
export const closeFound = (found, start, end, drift) =>
  addSamples(nothingFound(), closeSweep(found.flat(), start, end, drift).sort((a, b) => a.t - b.t))

/**
 * @template T
 * @param {T[]} items
 * @param {(item: T) => number} by
 * @returns {Map<number, T[]>} `Map.groupBy`, which an iPhone from before 2024 lacks
 */
function grouped(items, by) {
  /** @type {Map<number, T[]>} */
  const groups = new Map()
  for (const item of items) {
    const group = groups.get(by(item))
    if (group) group.push(item)
    else groups.set(by(item), [item])
  }
  return groups
}

/** @param {number[]} values  at least one @returns {number} */
function median(values) {
  const sorted = values.toSorted((a, b) => a - b)
  const half = sorted.length / 2
  return ((sorted[Math.ceil(half) - 1] ?? 0) + (sorted[Math.floor(half)] ?? 0)) / 2
}

/**
 * The height that enough samples of one direction give. Where rounds at different tilts both saw it,
 * it is from the one that had it nearest the middle of the picture, where the field of view matters
 * least. The mean of a good one and a poor one would be worse than the good one.
 * @param {Pick<Sample, 'alt' | 'of'>[]} samples
 * @returns {number | null} null when there are too few
 */
function heightFrom(samples) {
  const rounds = grouped(samples, ({ of }) => of?.round ?? 0)
  const heights = [...rounds.values()]
    .filter((round) => round.length >= MIN_SAMPLES)
    .map((round) => {
      const alt = median(round.map((sample) => sample.alt))
      return { alt, off: Math.abs(alt - median(round.map((sample) => sample.of?.tilt ?? alt))) }
    })
  return heights.sort((a, b) => a.off - b.off)[0]?.alt ?? null
}

/**
 * One point for each whole degree of direction with enough samples, at their median height, so that
 * the odd wrong frame changes nothing.
 * @param {(HorizonPoint & Pick<Sample, 'of'>)[]} samples
 * @returns {HorizonPoint[]} sorted by direction. Use this one to see what a sweep has covered:
 *   `sweepToPoints` drops points along a level stretch, which leaves gaps that aren't.
 */
export function sweepLine(samples) {
  return [...grouped(samples, ({ az }) => wrap360(Math.round(az)))]
    .flatMap(([az, all]) => {
      const alt = heightFrom(all)
      return alt === null ? [] : [{ az, alt: clampAlt(alt) }]
    })
    .sort((a, b) => a.az - b.az)
}

/**
 * @param {HorizonPoint[]} samples  from any number of frames
 * @returns {HorizonPoint[]} a tree line at the true height, with no margin (D-13), and no more points
 *   than it needs
 */
export const sweepToPoints = (samples) => thinLine(sweepLine(samples))

/**
 * The stretches that marks stand for, from one to the next in a run.
 * @param {Mark[]} marks  in the order they were made
 * @returns {{ from: number, span: number }[]} clockwise
 */
function joined(marks) {
  return marks.flatMap((mark, i) => {
    const last = marks[i - 1]
    if (last?.run !== mark.run) return []
    const turn = turnBetween(mark.az, last.az)
    return Math.abs(turn) > JOIN_DEG ? [] : [{ from: turn > 0 ? last.az : mark.az, span: Math.abs(turn) }]
  })
}

/**
 * What a sweep found, with marks in place of it: within `MERGE_DEG` of each, and all the way between
 * two of a run.
 * @param {Found} found
 * @param {Mark[]} marks
 * @returns {HorizonPoint[]} what is left of what the sweep found, a point for each degree
 */
export function unmarkedLine(found, marks) {
  const stretches = joined(marks)
  return sweepLine(found.flat()).filter(
    ({ az }) =>
      !marks.some((mark) => Math.abs(turnBetween(az, mark.az)) <= MERGE_DEG) &&
      !stretches.some(({ from, span }) => wrap360(az - from) <= span),
  )
}

/**
 * Leave out the gaps that a run of marks goes straight across on purpose.
 * @param {{ from: number, to: number }[]} gaps
 * @param {Mark[]} marks
 */
export function unjoinedGaps(gaps, marks) {
  const stretches = joined(marks)
  return gaps.filter(({ from, to }) => {
    const width = wrap360(to - from) || 360
    return !stretches.some((stretch) => wrap360(from - stretch.from) + width <= stretch.span + 1e-6)
  })
}

/**
 * @param {HorizonPoint[]} line
 * @returns {HorizonPoint[]} no more points than it needs
 */
export const thinLine = (line) => simplify(line, LINE_TOLERANCE)
