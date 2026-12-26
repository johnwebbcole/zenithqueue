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

const ARCSEC_PER_RADIAN = 206_265

/**
 * Arcseconds of sky per pixel.
 * @param {Rig} rig
 * @returns {number}
 */
export function pixelScale(rig) {
  return (ARCSEC_PER_RADIAN * rig.sensor.pixelUm) / 1000 / rig.focalMm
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
