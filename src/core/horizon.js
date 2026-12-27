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
