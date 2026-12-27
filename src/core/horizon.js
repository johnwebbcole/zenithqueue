/** @typedef {{ az: number, alt: number }} HorizonPoint */

const wrap360 = (/** @type {number} */ deg) => ((deg % 360) + 360) % 360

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
  const span = wrap360(hi.az - lo.az)
  return span ? lo.alt + (hi.alt - lo.alt) * (wrap360(a - lo.az) / span) : lo.alt
}

/** How far to each side of a correction the line falls back to what it was, in degrees. */
const FALL_BACK_DEG = 3

/**
 * Raise the trees to an altitude in one direction (D-26), falling back to the old line over 3° on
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

/**
 * @param {number} az
 * @returns {string} the nearest of the eight compass directions, such as southwest
 */
export function compassName(az) {
  return COMPASS[Math.round(wrap360(az) / 45) % COMPASS.length] ?? 'north'
}
