/** @typedef {{ az: number, alt: number }} HorizonPoint */

/**
 * @param {number} deg
 * @returns {number} the same direction, from 0 up to but not including 360
 */
export const wrap360 = (deg) => ((deg % 360) + 360) % 360

/**
 * Read an Observer Pro .hzn file: one "direction,altitude" pair per line.
 * @param {string} text
 * @returns {HorizonPoint[]} sorted by direction
 */
export function parseHzn(text) {
  /** @type {HorizonPoint[]} */
  const points = []
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return
    const [az = NaN, alt = NaN, ...extra] = line.split(',').map((part) => (part.trim() ? Number(part) : NaN))
    if (extra.length || !Number.isFinite(az) || !Number.isFinite(alt) || Math.abs(alt) > 90) {
      throw new Error(`Line ${i + 1} is not a "direction,altitude" pair: ${line.slice(0, 40)}`)
    }
    points.push({ az: wrap360(az), alt })
  })
  if (!points.length) throw new Error('The file has no horizon points')
  return points.sort((a, b) => a.az - b.az)
}

/** A number as a .hzn file holds it: at most 2 decimals, and no trailing zeros. */
const written = (/** @type {number} */ value) => Math.round(value * 100) / 100

/**
 * Write an Observer Pro .hzn file, which parseHzn reads back.
 * @param {HorizonPoint[]} points sorted by direction
 * @returns {string} one "direction,altitude" pair per line
 */
export function toHzn(points) {
  const rounded = points.map(({ az, alt }) => ({ az: written(az), alt: written(alt) }))
  // A direction a hair west of north rounds to 360, which reads back as 0 and would sort after the
  // points already there. They are written first, so the line steps the same way at north.
  const north = rounded.filter(({ az }) => az >= 360).map(({ alt }) => ({ az: 0, alt }))
  return [...north, ...rounded.filter(({ az }) => az < 360)].map(({ az, alt }) => `${az},${alt}\n`).join('')
}

/**
 * @param {string} name a mask's name
 * @returns {string} a .hzn file name for it, without characters a file name can't hold
 */
export function hznFileName(name) {
  // A leading dot would hide the file.
  const safe = name.replace(/[\u0000-\u001f\u007f/\\:*?"<>|]/g, '-').trim().replace(/^\.+/, '')
  return `${/^[-\s]*$/.test(safe) ? 'Tree line' : safe}.hzn`
}

/**
 * How a horizon file was read. `pairs` is plain "direction altitude" lines, which Stellarium,
 * N.I.N.A. and Telescopius all write alike, so nothing says which made it.
 * @typedef {'Observer Pro' | 'N.I.N.A.' | 'Stellarium' | 'pairs'} HorizonFormat
 */

/** Stellarium's `polygonal_horizon_list_mode`: degrees in one direction unit, and in one height unit. */
const STELLARIUM_MODES = {
  azDeg_altDeg: { unit: 1, fromZenith: false },
  azDeg_zdDeg: { unit: 1, fromZenith: true },
  azRad_altRad: { unit: 180 / Math.PI, fromZenith: false },
  azRad_zdRad: { unit: 180 / Math.PI, fromZenith: true },
  azGrad_altGrad: { unit: 0.9, fromZenith: false },
  azGrad_zdGrad: { unit: 0.9, fromZenith: true },
}

/**
 * Read from a Stellarium landscape.ini how its horizon list is written.
 * @param {string} text
 * @returns {{ unit: number, fromZenith: boolean, turn: number }} turn is in degrees, clockwise
 */
function listSettings(text) {
  /** @type {Map<string, string>} */
  const values = new Map()
  let section = ''
  for (const line of text.split(/\r?\n/).map((raw) => raw.trim())) {
    if (/^[;#]/.test(line)) continue
    const header = /^\[(.*)\]$/.exec(line)
    const [key = '', ...rest] = line.split('=')
    if (header) section = header[1] ?? ''
    else if (section === 'landscape' && rest.length) values.set(key.trim(), rest.join('=').trim())
  }
  if (!values.get('polygonal_horizon_list')) {
    throw new Error('The landscape.ini describes no horizon line, only a picture')
  }
  const name = values.get('polygonal_horizon_list_mode') || 'azDeg_altDeg'
  const mode = Object.entries(STELLARIUM_MODES).find(([key]) => key === name)?.[1]
  if (!mode) throw new Error(`The landscape.ini asks for “${name.slice(0, 40)}”, which ZenithQueue can’t read`)
  const turn = Number(values.get('polygonal_angle_rotatez') || 0)
  if (!Number.isFinite(turn)) throw new Error('polygonal_angle_rotatez in the landscape.ini is not a number')
  return { ...mode, turn }
}

/**
 * Read a horizon file from Observer Pro, Stellarium, N.I.N.A. or Telescopius.
 * Except for Observer Pro's, each line is a direction then an altitude, apart by commas, semicolons,
 * spaces or tabs, and lines starting with # or ; are comments.
 * @param {string} text
 * @param {{ fileName?: string, settings?: string }} [options] settings is Stellarium's landscape.ini
 * @returns {{ format: HorizonFormat, points: HorizonPoint[] }} points sorted by direction
 */
export function parseHorizon(text, { fileName = '', settings } = {}) {
  const extension = fileName.split('.').at(-1)?.toLowerCase()
  if (extension === 'hzn') return { format: 'Observer Pro', points: parseHzn(text) }
  const list = settings === undefined ? undefined : listSettings(settings)
  const { unit, fromZenith, turn } = list ?? { unit: 1, fromZenith: false, turn: 0 }
  /** @type {(HorizonPoint & { closing: boolean })[]} */
  const points = []
  let eitherWay = true
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim()
    if (!line || /^[#;]/.test(line)) return
    const fields = line.split(/\s*[,;]\s*|\s+/)
    const [first = NaN, second = NaN] = fields.map((part) => (part ? Number(part) : NaN))
    const bad = (/** @type {string} */ why) => new Error(`Line ${i + 1} ${why}: ${line.slice(0, 40)}`)
    // Stellarium reads the first two columns and ignores the rest.
    if ((!list && fields.length !== 2) || !Number.isFinite(first) || !Number.isFinite(second)) {
      throw bad('is not a direction and an altitude')
    }
    const az = first * unit
    const alt = fromZenith ? 90 - second * unit : second * unit
    // A right angle in radians comes out a hair over 90°.
    if (Math.abs(alt) > 90.001) throw bad('has an altitude past 90°. ZenithQueue reads the direction first')
    eitherWay &&= Math.abs(first) <= 90
    points.push({ az: wrap360(az + turn), alt: Math.min(90, Math.max(-90, alt)), closing: az >= 360 })
  })
  if (!points.length) throw new Error('The file has no horizon points')
  // Every second number is within 90 by now, so only the first column can tell the two orders apart.
  if (!list && eitherWay) {
    throw new Error(
      'Both columns stay within 90, so this file could be either “direction, altitude” or “altitude, direction”',
    )
  }
  // A point at 360° comes before one at 0°, so a line that ends at another height steps at north.
  points.sort((a, b) => a.az - b.az || Number(b.closing) - Number(a.closing))
  return {
    format: list ? 'Stellarium' : extension === 'hrz' ? 'N.I.N.A.' : 'pairs',
    points: points.map(({ az, alt }) => ({ az, alt })),
  }
}

/**
 * Sort out what was chosen to import: one mask or horizon file, or a Stellarium horizon file with
 * its landscape.ini.
 * @template {{ name: string }} T
 * @param {T[]} files
 * @returns {{ horizon: T, settings: T | undefined }}
 */
export function chooseHorizonFiles(files) {
  const is = (/** @type {string} */ extension) => (/** @type {T} */ file) => file.name.toLowerCase().endsWith(extension)
  if (files.some(is('.zip'))) {
    throw new Error('ZenithQueue can’t open a zip. Unzip it, then choose the horizon file and its landscape.ini')
  }
  const inis = files.filter(is('.ini'))
  const [horizon, ...others] = files.filter((file) => !inis.includes(file))
  if (!horizon && inis.length === 1) {
    throw new Error('A landscape.ini holds only settings. Choose it together with the horizon file it names')
  }
  if (!horizon || others.length || inis.length > 1 || (inis.length && is('.png')(horizon))) {
    throw new Error('Choose one horizon file, or a Stellarium horizon file with its landscape.ini')
  }
  return { horizon, settings: inis[0] }
}

/**
 * Read an Observer Pro PNG mask: 360° wide, 180° tall, horizon across the middle.
 * Samples the column at each whole degree. That never touches the last degree,
 * where Observer Pro's outline falsely drops to the horizon.
 * @param {{ data: ArrayLike<number>, width: number, height: number }} image RGBA pixels
 * @returns {HorizonPoint[]}
 */
export function horizonFromMask({ data, width, height }) {
  return Array.from({ length: 360 }, (_, az) => {
    const x = Math.min(width - 1, Math.round((az / 360) * width))
    let row = 0
    while (row < height && (data[(row * width + x) * 4 + 3] ?? 0) < 128) row++
    return { az, alt: Math.max(0, 90 - (180 * row) / height) }
  })
}

/**
 * Tree height in a compass direction, interpolated, joining the ends across north.
 * @param {HorizonPoint[]} points sorted by direction
 * @param {number} az
 */
export function treeAltitude(points, az) {
  const a = wrap360(az)
  // Halve the line rather than walk it: every step of every target asks, and on screen the points
  // are reactive, so each one read is costly.
  let after = 0
  let end = points.length
  while (after < end) {
    const middle = (after + end) >> 1
    if ((points[middle]?.az ?? 0) > a) end = middle
    else after = middle + 1
  }
  const hi = points[after] ?? points[0]
  const lo = points[after - 1] ?? points.at(-1)
  if (!hi || !lo) return 0
  // No span means one direction is all there is, so the line runs a whole turn back to it.
  const span = wrap360(hi.az - lo.az) || 360
  return lo.alt + (hi.alt - lo.alt) * (wrap360(a - lo.az) / span)
}

/**
 * The fewest points that keep a line within `toleranceDeg` of the original at every direction, for
 * editing by hand. An imported mask can have one at every degree. The highest point is always kept,
 * and is where the circle is cut.
 * @param {HorizonPoint[]} points sorted by direction
 * @param {number} toleranceDeg
 * @returns {HorizonPoint[]} some of the same points, in the same order
 */
export function simplify(points, toleranceDeg) {
  const top = points.reduce((best, point, i) => (point.alt > (points[best]?.alt ?? -Infinity) ? i : best), 0)
  const first = points[top]
  if (!first) return []
  // The line from the highest point round to itself again, as degrees from that point.
  const path = [...points.slice(top), ...points.slice(0, top)].map(({ az, alt }, i) => {
    const x = wrap360(az - first.az)
    // A point just before the first in the same direction is a whole turn along, not at the start.
    return { x: !x && i >= points.length - top ? 360 : x, alt }
  })
  path.push({ x: 360, alt: first.alt })
  const allowed = toleranceDeg + 1e-9

  // Shortest path from one end to the other, over the straight lines that stay close enough.
  const steps = path.map((_, i) => (i ? Infinity : 0))
  const from = path.map(() => 0)
  path.forEach((start, i) => {
    // The slopes from here that pass close enough to every point gone by.
    let low = -Infinity
    let high = Infinity
    for (let j = i + 1; j < path.length && low <= high; j++) {
      const end = /** @type {{ x: number, alt: number }} */ (path[j])
      const run = end.x - start.x
      const slope = (end.alt - start.alt) / run
      const next = (steps[i] ?? 0) + 1
      if ((!run || (slope >= low - 1e-12 && slope <= high + 1e-12)) && next < (steps[j] ?? 0)) {
        steps[j] = next
        from[j] = i
      }
      if (run) {
        low = Math.max(low, (end.alt - allowed - start.alt) / run)
        high = Math.min(high, (end.alt + allowed - start.alt) / run)
      } else if (path[j + 1]?.x !== start.x && Math.abs(end.alt - start.alt) > allowed) {
        // Past a step, the line leaves from the last point in that direction, so a straight line
        // from another height there can't carry on.
        low = Infinity
        high = -Infinity
      }
    }
  })

  const kept = new Set()
  for (let j = path.length - 1; j > 0; ) {
    j = from[j] ?? 0
    kept.add((j + top) % points.length)
  }
  return points.filter((_, i) => kept.has(i))
}

/** How close two points edited by hand may come, in degrees. */
const MIN_GAP_DEG = 1

/** From the ground to straight up, which is what can be edited. */
const clampAlt = (/** @type {number} */ alt) => Math.min(90, Math.max(0, alt))

/** The shorter way round from one direction to another, from -180 up to 180. */
const turn = (/** @type {number} */ from, /** @type {number} */ to) => wrap360(to - from + 180) - 180

/** A new line in order of direction. The sort keeps two points that share a direction as they were. */
const inOrder = (/** @type {HorizonPoint[]} */ points) => points.sort((a, b) => a.az - b.az)

/**
 * Move one point. It stops a degree short of the points on either side, so it never passes them.
 * @param {HorizonPoint[]} points sorted by direction
 * @param {number} index
 * @param {HorizonPoint} to  where to put it, in any number of turns. The altitude is kept from 0 to 90.
 * @returns {{ points: HorizonPoint[], index: number }} a new line, and where the point now is in it,
 *   which changes when it crosses north
 */
export function movePoint(points, index, to) {
  const current = points[index]
  if (!current) return { points, index }
  let az = wrap360(to.az)
  if (points.length > 1) {
    const gaps = points.map((point, i) => wrap360((points[(i + 1) % points.length] ?? point).az - point.az))
    // Every point in one direction still leaves a whole turn after the last.
    if (!gaps.some(Boolean)) gaps[gaps.length - 1] = 360
    const before = gaps.at(index - 1) ?? 0
    const after = gaps[index] ?? 0
    const previous = points.at(index - 1) ?? current
    const least = Math.min(MIN_GAP_DEG, before)
    const most = before + after - Math.min(MIN_GAP_DEG, after)
    let along = wrap360(az - previous.az)
    if (along < least || along > most) {
      along = Math.abs(turn(along, least)) < Math.abs(turn(along, most)) ? least : most
    }
    az = wrap360(previous.az + along)
  }
  // Adding and taking away directions leaves crumbs, and an unmoved point should not change.
  if (Math.abs(turn(current.az, az)) < 1e-9) az = current.az
  const moved = { az, alt: clampAlt(to.alt) }
  const next = inOrder(points.with(index, moved))
  return { points: next, index: next.indexOf(moved) }
}

/**
 * Add a point, or change the one within a degree of that direction.
 * @param {HorizonPoint[]} points sorted by direction
 * @param {number} az
 * @param {number} [alt]  left out, the point goes on the line, and one already there stays as it is
 * @returns {{ points: HorizonPoint[], index: number }} the line, new if changed, and where the point is
 */
export function addPoint(points, az, alt) {
  const near = points.findIndex((point) => Math.abs(turn(az, point.az)) < MIN_GAP_DEG)
  const found = points[near]
  if (found) {
    if (alt === undefined) return { points, index: near }
    return { points: points.with(near, { az: found.az, alt: clampAlt(alt) }), index: near }
  }
  const added = { az: wrap360(az), alt: clampAlt(alt ?? treeAltitude(points, az)) }
  const next = inOrder([...points, added])
  return { points: next, index: next.indexOf(added) }
}

/**
 * @param {HorizonPoint[]} points
 * @param {number} index
 * @returns {HorizonPoint[]} without that point, or `points` itself when it is the only one, since a
 *   mask with no points isn't kept
 */
export function removePoint(points, index) {
  return points.length > 1 && points[index] ? points.toSpliced(index, 1) : points
}

/** Above this many points, a phone can't tell them apart to drag one. */
const MOST_TO_DRAG = 72
/** How far a line thinned out for editing may stray from the original, in degrees. */
const EDIT_TOLERANCE_DEG = 0.5

/**
 * @param {HorizonPoint[]} points sorted by direction
 * @returns {HorizonPoint[]} the points to edit: `points` itself unless there are too many to drag
 */
export function forEditing(points) {
  return points.length > MOST_TO_DRAG ? simplify(points, EDIT_TOLERANCE_DEG) : points
}

/** @returns {HorizonPoint[]} a tree line with no trees yet, to build one from */
export function openHorizon() {
  return Array.from({ length: 8 }, (_, i) => ({ az: i * 45, alt: 0 }))
}

/** How far to each side of a correction the line falls back to what it was, in degrees. */
const FALL_BACK_DEG = 3

/**
 * Raise the trees to an altitude in one direction (D-46), falling back to the old line over 3° on
 * each side. A mask may have a point at every degree, so a single new point would be a narrow spike.
 * No point is ever lowered.
 * @param {HorizonPoint[]} points sorted by direction
 * @param {number} az
 * @param {number} alt  the trees' true height: the margin is applied when planning (D-13)
 * @returns {HorizonPoint[]} a new line sorted by direction, or `points` itself when the trees there
 *   are already that high
 */
export function raiseTrees(points, az, alt) {
  if (treeAltitude(points, az) >= alt) return points
  const center = wrap360(az)
  const left = treeAltitude(points, center - FALL_BACK_DEG)
  const right = treeAltitude(points, center + FALL_BACK_DEG)
  // The two ends hold the old line in place, and the middle is where it is raised to.
  const added = [
    { az: wrap360(center - FALL_BACK_DEG), alt: left },
    { az: center, alt: treeAltitude(points, center) },
    { az: wrap360(center + FALL_BACK_DEG), alt: right },
  ].filter((add) => !points.some((point) => point.az === add.az))
  return [...points, ...added]
    .sort((a, b) => a.az - b.az)
    .map((point) => {
      const from = wrap360(point.az - center + 180) - 180
      const share = 1 - Math.abs(from) / FALL_BACK_DEG
      if (share <= 0) return point
      const ramp = alt * share + (from < 0 ? left : right) * (1 - share)
      return ramp > point.alt ? { az: point.az, alt: ramp } : point
    })
}

const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest']

const LETTERS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']

/** Which of the eight directions is nearest, counting clockwise from north. */
const nearest = (/** @type {number} */ az) => Math.round(wrap360(az) / 45) % COMPASS.length

/**
 * @param {number} az
 * @returns {string} the nearest of the eight compass directions, such as southwest
 */
export function compassName(az) {
  return COMPASS[nearest(az)] ?? 'north'
}

/**
 * @param {number} az
 * @returns {string} the letters of the nearest of the eight compass directions, such as SW
 */
export function compassLetters(az) {
  return LETTERS[nearest(az)] ?? 'N'
}
