import { AngleBetween, Body, Equator, Horizon, Illumination, MakeTime, Observer, Spherical, VectorFromSphere } from 'astronomy-engine'
import { isBroadband } from './gear.js'

/** @typedef {import('./sky.js').Site} Site */
/**
 * The moon as seen from a site at one time.
 * @typedef {object} MoonPoint
 * @property {number} alt  degrees above the horizon, corrected for refraction
 * @property {number} lit  the share of its face that is lit, 0 to 1
 * @property {number} ra  degrees, J2000
 * @property {number} dec  degrees, J2000
 */
/** @typedef {{ alt: number, lit: number, distance: number }} Moon  as a target sees it; distance in degrees */

/** A dual-band target closer to a bright moon than this is spoiled (D-15). */
export const MOON_DISTANCE_DEG = 40
/** The moon is bright when more of its face than this is lit (D-15). */
export const BRIGHT_MOON_LIT = 0.5

/**
 * Where the moon is, and how much of it is lit. It is near enough for the site to matter: the
 * moon can sit a degree from where the center of the Earth would see it.
 * @param {Site} site
 * @param {Date} date
 * @returns {MoonPoint}
 */
export function moonAt(site, date) {
  const time = MakeTime(date)
  const observer = new Observer(site.lat, site.lon, site.elevM)
  const now = Equator(Body.Moon, time, observer, true, true)
  const j2000 = Equator(Body.Moon, time, observer, false, true)
  return {
    alt: Horizon(time, observer, now.ra, now.dec, 'normal').altitude,
    lit: Illumination(Body.Moon, time).phase_fraction,
    ra: j2000.ra * 15,
    dec: j2000.dec,
  }
}

/**
 * `moonAt` for one site, remembering each answer, so a list of targets works out each step once.
 * @param {Site} site
 * @returns {(date: Date) => MoonPoint}
 */
export function moonThrough(site) {
  /** @type {Map<number, MoonPoint>} */
  const known = new Map()
  return (date) => {
    const moon = known.get(+date) ?? moonAt(site, date)
    known.set(+date, moon)
    return moon
  }
}

/**
 * The moon as one target sees it.
 * @param {import('./sky.js').SkyPosition} target
 * @param {MoonPoint} moon
 * @returns {Moon}
 */
export function moonFrom(target, { alt, lit, ra, dec }) {
  const time = MakeTime(0)
  const toward = (/** @type {import('./sky.js').SkyPosition} */ p) => VectorFromSphere(new Spherical(p.dec, p.ra, 1), time)
  return { alt, lit, distance: AngleBetween(toward(target), toward({ ra, dec })) }
}

/**
 * Whether the moon leaves a filter usable. One below the horizon never blocks anything (Q-5).
 * @param {import('./gear.js').Filter} filter
 * @param {Moon} moon
 * @returns {boolean}
 */
export function moonAllows(filter, { alt, lit, distance }) {
  if (alt <= 0) return true
  if (isBroadband(filter)) return false
  return lit <= BRIGHT_MOON_LIT || distance >= MOON_DISTANCE_DEG
}
