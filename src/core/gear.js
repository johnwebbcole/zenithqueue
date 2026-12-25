/** @typedef {'broadband' | 'ha' | 'hb' | 'oiii' | 'sii'} Band */
/** @typedef {{ id: string, name: string, passes: Band[] }} Filter */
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
