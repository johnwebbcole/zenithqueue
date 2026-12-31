/**
 * How far magnetic north is from true north, worked out on the device from the World Magnetic Model
 * (D-46, D-49). It knows the earth's field and nothing about metal near the phone.
 *
 * The method is the one in the model's technical report, https://doi.org/10.25923/prbc-s316.
 */
import { WMM_COEFFICIENTS, WMM_EPOCH, WMM_LAST_DAY } from '../data/wmm.js'
import { wrap360 } from './horizon.js'

/** @typedef {import('./sky.js').Site} Site */

const RAD = Math.PI / 180
const DAY_MS = 24 * 3600 * 1000
/** The radius the model's coefficients are for, in meters. */
const MODEL_RADIUS = 6_371_200
/** The WGS 84 ellipsoid: its radius at the equator in meters, and the square of its eccentricity. */
const EQUATOR_RADIUS = 6_378_137
const FLATTENING = 1 / 298.257223563
const ECCENTRICITY_2 = FLATTENING * (2 - FLATTENING)

const LAST_MOMENT = Date.parse(WMM_LAST_DAY) + DAY_MS

/** @param {Date} date */
function decimalYear(date) {
  const year = date.getUTCFullYear()
  const start = Date.UTC(year, 0, 1)
  return year + (date.getTime() - start) / (Date.UTC(year + 1, 0, 1) - start)
}

/** Where the values of one degree and order are kept in a flat list. */
const indexOf = (/** @type {number} */ n, /** @type {number} */ m) => (n * (n + 1)) / 2 + m

/**
 * The difference between a compass and true north. Close to the magnetic poles, in the Arctic and off
 * Antarctica, the number means little, and so does a compass.
 * @param {Site} site  elevM is above sea level and the model wants it above the ellipsoid. They differ
 *   by up to about 100 m, which changes nothing that matters here.
 * @param {Date} date
 * @returns {{ deg: number, stale: boolean }} deg is positive when magnetic north is east of true
 *   north, from -180 to 180. stale is true past the last day the model is meant for.
 */
export function declination(site, date) {
  const years = decimalYear(date) - WMM_EPOCH
  const [sinLat, cosLat] = [Math.sin(site.lat * RAD), Math.cos(site.lat * RAD)]

  // The site's latitude is geodetic, square to the ellipsoid. The model's is from the earth's center.
  const curve = EQUATOR_RADIUS / Math.sqrt(1 - ECCENTRICITY_2 * sinLat ** 2)
  const outward = (curve + site.elevM) * cosLat
  const up = (curve * (1 - ECCENTRICITY_2) + site.elevM) * sinLat
  const radius = Math.hypot(outward, up)
  const [sin, cos] = [up / radius, outward / radius]

  // Schmidt semi-normalized Legendre functions of the latitude, and their slopes toward the south.
  const p = [1]
  const slope = [0]
  let [north, east, down] = [0, 0, 0]
  for (const [n, m, g, h, gYearly, hYearly] of WMM_COEFFICIENTS) {
    const [i, before, last] = [indexOf(n, m), indexOf(n - 1, m), indexOf(n - 2, m)]
    if (n === m) {
      const scale = n === 1 ? 1 : Math.sqrt(1 - 1 / (2 * n))
      const [pUp = 0, slopeUp = 0] = [p[indexOf(n - 1, n - 1)], slope[indexOf(n - 1, n - 1)]]
      p[i] = scale * cos * pUp
      slope[i] = scale * (cos * slopeUp + sin * pUp)
    } else {
      const [scale, back] = [Math.sqrt(n ** 2 - m ** 2), Math.sqrt((n - 1) ** 2 - m ** 2)]
      const [p1 = 0, slope1 = 0] = [p[before], slope[before]]
      // Two degrees back there may be no such order, and then `back` is 0.
      const [p2 = 0, slope2 = 0] = back ? [p[last], slope[last]] : []
      p[i] = ((2 * n - 1) * sin * p1 - back * p2) / scale
      slope[i] = ((2 * n - 1) * (sin * slope1 - cos * p1) - back * slope2) / scale
    }

    const [pNow = 0, slopeNow = 0] = [p[i], slope[i]]
    const [gNow, hNow] = [g + years * gYearly, h + years * hYearly]
    const [cosLon, sinLon] = [Math.cos(m * site.lon * RAD), Math.sin(m * site.lon * RAD)]
    const nearer = (MODEL_RADIUS / radius) ** (n + 2)
    const along = gNow * cosLon + hNow * sinLon
    north += nearer * along * slopeNow
    // At a pole `cos` is tiny but not 0, and so is `pNow` when m isn't 0, so this stays finite.
    east += (nearer * m * (gNow * sinLon - hNow * cosLon) * pNow) / cos
    down -= nearer * (n + 1) * along * pNow
  }

  // Tilt north from the earth's center back to square with the ellipsoid. East needs no change.
  const [sinTilt, cosTilt] = [sin * cosLat - cos * sinLat, cos * cosLat + sin * sinLat]
  const level = north * cosTilt - down * sinTilt
  return { deg: Math.atan2(east, level) / RAD, stale: date.getTime() >= LAST_MOMENT }
}

/**
 * @param {number} heading  from a compass
 * @param {number} deg  the declination there
 * @returns {number} the same direction from true north, from 0 up to 360
 */
export const toTrue = (heading, deg) => wrap360(heading + deg)
