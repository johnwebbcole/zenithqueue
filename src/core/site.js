/** @typedef {import('./sky.js').Site} Site */
/** @typedef {{ name: string, lat: string, lon: string, elevM: string, tz: string }} SiteFields what the form holds, as typed */
/** @typedef {Partial<Record<keyof SiteFields, string>>} SiteErrors a message for each field that is wrong */
/** @typedef {{ site: Site, errors: null } | { site: null, errors: SiteErrors }} ParsedSite */

const NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)(e-?\d+)?$/i

/** Text pasted from a map or web page often uses a real minus sign. */
const plain = (/** @type {string} */ text) => text.trim().replace(/^−/, '-')

/**
 * @param {string} text  what was typed
 * @returns {number} NaN when it isn't a plain number
 */
export const toNumber = (text) => (NUMBER.test(plain(text)) ? Number(plain(text)) : NaN)

/** @param {string} timeZone */
function knowsTimeZone(timeZone) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone })
    return true
  } catch {
    return false
  }
}

/**
 * Check what was typed. South and west are negative, and elevation is in meters.
 * @param {SiteFields} fields
 * @returns {ParsedSite}
 */
export function parseSite(fields) {
  /** @type {SiteErrors} */
  const errors = {}

  /**
   * @param {'lat' | 'lon' | 'elevM'} key
   * @param {string} label
   * @param {number} min
   * @param {number} max
   */
  const number = (key, label, min, max) => {
    const text = plain(fields[key])
    const value = Number(text)
    if (!text) errors[key] = `Enter the ${label}.`
    else if (!NUMBER.test(text)) errors[key] = `The ${label} must be a number, such as ${min / 4}.`
    else if (value < min || value > max) errors[key] = `The ${label} must be from ${min} to ${max}.`
    return value
  }

  const name = fields.name.trim()
  if (!name) errors.name = 'Enter a name.'
  const lat = number('lat', 'latitude', -90, 90)
  const lon = number('lon', 'longitude', -180, 180)
  const elevM = number('elevM', 'elevation', -500, 9000)
  const tz = fields.tz.trim()
  if (!tz) errors.tz = 'Enter a time zone.'
  else if (!knowsTimeZone(tz)) errors.tz = 'Unknown time zone. Use a name such as America/Chicago.'

  return Object.keys(errors).length
    ? { site: null, errors }
    : { site: { name, lat, lon, elevM, tz }, errors: null }
}

/** The form's fields, from top to bottom. */
const FORM_ORDER = /** @type {const} */ (['name', 'lat', 'lon', 'elevM', 'tz'])

/**
 * @param {SiteErrors} errors
 * @returns {keyof SiteFields | null} the highest field on the form that is wrong
 */
export const firstWrongField = (errors) => FORM_ORDER.find((key) => errors[key]) ?? null

/**
 * The time zone fills itself in, so it doesn't count as typing.
 * @param {SiteFields} fields
 * @returns {boolean} true when nothing has been typed
 */
export const isBlankSite = ({ name, lat, lon, elevM }) => ![name, lat, lon, elevM].some((text) => text.trim())

/**
 * The form's text for a saved site, or an empty form.
 * @param {Site | null} site
 * @param {string} deviceTz the time zone to start with when no site is saved
 * @returns {SiteFields}
 */
export function siteFields(site, deviceTz) {
  if (!site) return { name: '', lat: '', lon: '', elevM: '', tz: deviceTz }
  const { name, lat, lon, elevM, tz } = site
  return { name, lat: String(lat), lon: String(lon), elevM: String(elevM), tz }
}

/**
 * Put the device's position in the form. The name stays, and so does the elevation when the
 * device doesn't report one.
 * @param {SiteFields} fields
 * @param {{ latitude: number, longitude: number, altitude: number | null }} coords
 * @param {string} deviceTz
 * @returns {SiteFields}
 */
export function fillFromDevice(fields, coords, deviceTz) {
  // Five decimals is about a meter.
  const degrees = (/** @type {number} */ value) => String(Number(value.toFixed(5)))
  return {
    ...fields,
    lat: degrees(coords.latitude),
    lon: degrees(coords.longitude),
    elevM: coords.altitude === null ? fields.elevM : String(Math.round(coords.altitude)),
    tz: deviceTz,
  }
}

/**
 * Add or remove a leading minus sign, for keypads that don't have one.
 * @param {string} text
 * @returns {string}
 */
export function toggleSign(text) {
  const value = plain(text)
  return value.startsWith('-') ? value.slice(1) : `-${value.replace(/^\+/, '')}`
}
