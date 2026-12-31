import { toNumber } from './site.js'

/** @typedef {'broadband' | 'ha' | 'hb' | 'oiii' | 'sii'} Band */
/**
 * `search` is what to search other people's images for, where the full name would match few.
 * @typedef {{ id: string, name: string, passes: Band[], search?: string }} Filter
 */
/** @typedef {{ name: string, wPx: number, hPx: number, pixelUm: number }} Sensor */
/**
 * @typedef {object} Rig
 * @property {string} id
 * @property {string} name
 * @property {number} focalMm
 * @property {number} apertureMm
 * @property {Sensor} sensor
 * @property {string[]} filters  filter ids, in wheel order
 * @property {number} minAltDeg
 * @property {number} refocusEveryC  the change in temperature, in °C, that calls for a refocus
 * @property {number} refocusMin  minutes one refocus takes
 */

/** @typedef {Omit<Rig, 'id' | 'filters'>} RigSpec  what a person describes a scope by */
/** @typedef {Omit<Rig, 'filters'>} StoredRig  as saved: there is one filter wheel, so no scope lists its own */
/**
 * What the scope form holds, as typed. `focalMm` is the scope's own, and `reducer` multiplies it.
 * @typedef {Record<'name' | 'focalMm' | 'reducer' | 'apertureMm' | 'camera' | 'wPx' | 'hPx' | 'pixelUm'
 *   | 'minAltDeg' | 'refocusEveryC' | 'refocusMin', string>} RigFields
 */
/** @typedef {Partial<Record<keyof RigFields, string>>} RigErrors  a message for each field that is wrong */
/** @typedef {{ name: string, passes: Band[] }} FilterFields */
/** @typedef {Partial<Record<keyof FilterFields, string>>} FilterErrors */

/** @type {Band[]} */
export const BANDS = ['broadband', 'ha', 'hb', 'oiii', 'sii']

/** @type {Record<Band, string>} */
export const BAND_NAMES = { broadband: 'All colors (broadband)', ha: 'Ha', hb: 'Hb', oiii: 'OIII', sii: 'SII' }

/**
 * @param {Band[]} passes
 * @returns {string} the light let through, such as "Ha + OIII"
 */
export function lightText(passes) {
  if (passes.includes('broadband') && passes.length === 1) return 'Broadband'
  return BANDS.filter((band) => passes.includes(band)).map((band) => BAND_NAMES[band]).join(' + ') || 'blocks all light'
}

/** A scope's minimum altitude starts here and can only be raised (D-13). */
export const MIN_ALT_DEG = 30

/** The range each number of a scope must be in, and what to call it. */
const RANGES = /** @type {const} */ ({
  focalMm: ['focal length', 10, 100_000],
  apertureMm: ['aperture', 1, 10_000],
  wPx: ['width in pixels', 1, 100_000],
  hPx: ['height in pixels', 1, 100_000],
  pixelUm: ['pixel size', 0.1, 100],
  minAltDeg: ['minimum altitude', MIN_ALT_DEG, 89],
  refocusEveryC: ['temperature change', 0.1, 100],
  refocusMin: ['refocus time', 0, 120],
})
/** @typedef {keyof typeof RANGES} NumberKey */
const NUMBERS = /** @type {NumberKey[]} */ (Object.keys(RANGES))
const PIXELS = new Set(['wPx', 'hPx'])
const REDUCER = /** @type {const} */ (['multiplier', 0.1, 10])

/** @returns {string | null} what is wrong with a number, or null */
function wrong(/** @type {number} */ value, /** @type {readonly [string, number, number]} */ [label, min, max]) {
  return value >= min && value <= max ? null : `The ${label} must be a number from ${min} to ${max}.`
}

/** A reducer's sum, such as 540 × 0.8, is kept to a tenth of a millimeter. */
const reduced = (/** @type {RigFields} */ fields) =>
  Math.round(toNumber(fields.focalMm) * toNumber(fields.reducer) * 10) / 10

/**
 * @param {Rig | StoredRig | null} rig  null for a new one
 * @returns {RigFields} the form's text. A saved focal length already has any reducer in it.
 */
export function rigFields(rig) {
  const { name = '', focalMm, apertureMm, sensor, minAltDeg, refocusEveryC, refocusMin } = rig ?? {}
  const text = (/** @type {number | undefined} */ value, start = '') => (value === undefined ? start : String(value))
  return {
    name,
    focalMm: text(focalMm),
    reducer: '1',
    apertureMm: text(apertureMm),
    camera: sensor?.name ?? '',
    wPx: text(sensor?.wPx),
    hPx: text(sensor?.hPx),
    pixelUm: text(sensor?.pixelUm),
    minAltDeg: text(minAltDeg, String(MIN_ALT_DEG)),
    refocusEveryC: text(refocusEveryC, '2'),
    refocusMin: text(refocusMin, '3'),
  }
}

/**
 * The frame and image scale of what has been typed, as far as the optics go.
 * @param {RigFields} fields
 * @returns {{ focalMm: number, frame: [number, number], scale: number } | null} null until the focal
 *   length, multiplier and camera make sense
 */
export function opticsOf(fields) {
  const focalMm = reduced(fields)
  const [wPx, hPx, pixelUm] = [toNumber(fields.wPx), toNumber(fields.hPx), toNumber(fields.pixelUm)]
  const bad =
    wrong(toNumber(fields.reducer), REDUCER) ||
    wrong(focalMm, RANGES.focalMm) ||
    wrong(wPx, RANGES.wPx) ||
    wrong(hPx, RANGES.hPx) ||
    wrong(pixelUm, RANGES.pixelUm)
  if (bad) return null
  const sensor = { name: '', wPx, hPx, pixelUm }
  const rig = /** @type {Rig} */ ({ focalMm, sensor })
  return { focalMm, frame: frameArcmin(rig), scale: pixelScale(rig) }
}

/**
 * @param {RigFields} fields
 * @returns {{ rig: RigSpec, errors: null } | { rig: null, errors: RigErrors }}
 */
export function validateRig(fields) {
  /** @type {RigErrors} */
  const errors = {}
  const name = fields.name.trim()
  if (!name) errors.name = 'Enter a name.'
  const camera = fields.camera.trim()
  if (!camera) errors.camera = 'Enter the camera’s name.'

  const value = /** @type {Record<NumberKey, number>} */ ({})
  for (const key of NUMBERS) {
    value[key] = toNumber(fields[key])
    const message = wrong(value[key], RANGES[key])
    if (message) errors[key] = message
    else if (PIXELS.has(key) && !Number.isInteger(value[key])) errors[key] = `The ${RANGES[key][0]} must be a whole number.`
  }
  const multiplier = wrong(toNumber(fields.reducer), REDUCER)
  if (multiplier) errors.reducer = multiplier
  else if (!errors.focalMm) {
    value.focalMm = reduced(fields)
    const message = wrong(value.focalMm, RANGES.focalMm)
    if (message) errors.focalMm = message
  }

  if (Object.keys(errors).length) return { rig: null, errors }
  const { focalMm, apertureMm, wPx, hPx, pixelUm, minAltDeg, refocusEveryC, refocusMin } = value
  const sensor = { name: camera, wPx, hPx, pixelUm }
  return { rig: { name, focalMm, apertureMm, sensor, minAltDeg, refocusEveryC, refocusMin }, errors: null }
}

/**
 * @param {Filter | null} filter  null for a new one
 * @returns {FilterFields}
 */
export function filterFields(filter) {
  return { name: filter?.name ?? '', passes: [...(filter?.passes ?? [])] }
}

/**
 * A filter that passes nothing is valid: it is a cover, and is never chosen for a target.
 * @param {FilterFields} fields
 * @returns {{ filter: FilterFields, errors: null } | { filter: null, errors: FilterErrors }}
 */
export function validateFilter(fields) {
  /** @type {FilterErrors} */
  const errors = {}
  const name = fields.name.trim()
  if (!name) errors.name = 'Enter a name.'
  const passes = BANDS.filter((band) => fields.passes.includes(band))
  if (passes.includes('broadband') && passes.length > 1) errors.passes = 'Choose all colors or single lines, not both.'
  else if (passes.length !== fields.passes.length) errors.passes = 'Choose from the light listed.'
  return Object.keys(errors).length ? { filter: null, errors } : { filter: { name, passes }, errors: null }
}

const isObject = (/** @type {unknown} */ value) => typeof value === 'object' && value !== null

/** An id goes into keys such as "rig:target", so it holds no colon. */
const isId = (/** @type {unknown} */ id) => typeof id === 'string' && /^[^:]+$/.test(id)

/**
 * @param {unknown} value
 * @returns {value is StoredRig} whether it is a saved scope that can be planned with
 */
export function isStoredRig(value) {
  if (!isObject(value)) return false
  const rig = /** @type {StoredRig} */ (value)
  if (!isId(rig.id) || typeof rig.name !== 'string' || !isObject(rig.sensor) || typeof rig.sensor.name !== 'string') {
    return false
  }
  const numbers = [rig.focalMm, rig.apertureMm, rig.sensor.wPx, rig.sensor.hPx, rig.sensor.pixelUm]
  if (![...numbers, rig.minAltDeg, rig.refocusEveryC, rig.refocusMin].every(Number.isFinite)) return false
  return !validateRig(rigFields(rig)).errors
}

/**
 * @param {unknown} value
 * @returns {value is Filter} whether it is a saved filter
 */
export function isStoredFilter(value) {
  if (!isObject(value)) return false
  const { id, name, passes, search } = /** @type {Filter} */ (value)
  if (!isId(id) || typeof name !== 'string' || !Array.isArray(passes)) return false
  if (search !== undefined && typeof search !== 'string') return false
  return !validateFilter({ name, passes }).errors
}

/**
 * @param {unknown} list
 * @param {(value: unknown) => value is { id: string }} usable
 * @returns {boolean} whether every item can be used, each with an id of its own
 */
export function isGearList(list, usable) {
  return Array.isArray(list) && list.every(usable) && new Set(list.map(({ id }) => id)).size === list.length
}

const ARCSEC_PER_RADIAN = 206_265

/**
 * Arcseconds of sky per pixel.
 * @param {Rig} rig
 * @returns {number}
 */
export function pixelScale(rig) {
  return (ARCSEC_PER_RADIAN * rig.sensor.pixelUm) / 1000 / rig.focalMm
}

/** An image scale below this, in arcseconds per pixel, is fine: small targets fill enough pixels, and seeing shows. */
export const FINE_SCALE_ARCSEC = 1

/**
 * Whether a scope's pixels are finer than 1 arcsecond (D-42, Q-7).
 * @param {Rig} rig
 * @returns {boolean}
 */
export function isFineScale(rig) {
  return pixelScale(rig) < FINE_SCALE_ARCSEC
}

/**
 * Width and height of the frame in arcminutes.
 * @param {Rig} rig
 * @returns {[number, number]}
 */
export function frameArcmin(rig) {
  const scale = pixelScale(rig) / 60
  return [rig.sensor.wPx * scale, rig.sensor.hPx * scale]
}

/**
 * The filters in a rig's wheel, in wheel order.
 * @param {Rig} rig
 * @param {Filter[]} filters  every filter known
 * @returns {Filter[]}
 */
export function wheelOf(rig, filters) {
  return rig.filters.flatMap((id) => filters.find((filter) => filter.id === id) ?? [])
}

/**
 * Whether a filter passes all colors, not only a few narrow lines.
 * @param {Filter} filter
 * @returns {boolean}
 */
export function isBroadband(filter) {
  return filter.passes.includes('broadband')
}
