import { Body, Equator, Horizon, MakeTime, Observer } from 'astronomy-engine'
import { BRIGHT_STARS } from '../data/brightStars.js'
import { treeAltitude } from './horizon.js'
import { moonAt } from './moon.js'
import { altAz } from './sky.js'

/** @typedef {import('./sky.js').Site} Site */
/** @typedef {{ id: string, name: string, kind: 'moon' | 'star', az: number, alt: number }} BrightObject */

/** The lowest that north is checked on. */
export const CHECK_MIN_ALT = 10
/** The highest. Near straight up, a direction means little. */
export const CHECK_MAX_ALT = 70
/** How far above the traced line it must be, since the line may be off until it is checked. */
export const CHECK_CLEAR_DEG = 5
/** Stars are offered once the sun is further below the horizon than this. */
export const STAR_SUN_ALT = 6
/** The least of the moon's face that must be lit for it to be offered. */
export const MOON_MIN_LIT = 0.1

/**
 * @param {Site} site
 * @param {Date} date
 * @param {string} [refraction]  'normal' for where the air makes it appear, as Horizon takes it
 * @returns {{ az: number, alt: number }}
 */
function sunAt(site, date, refraction) {
  const time = MakeTime(date)
  const observer = new Observer(site.lat, site.lon, site.elevM)
  const { ra, dec } = Equator(Body.Sun, time, observer, true, true)
  const { azimuth, altitude } = Horizon(time, observer, ra, dec, refraction)
  return { az: azimuth, alt: altitude }
}

/**
 * Where the sun is, to warn before the camera is pointed at it. North is never checked on it (D-46).
 * @param {Site} site
 * @param {Date} date
 * @returns {{ az: number, alt: number }}
 */
export const sunAim = (site, date) => sunAt(site, date, 'normal')

/**
 * Twilight goes by where the sun really is. The correction for air makes it half a degree higher
 * at 6° down, where nobody sees it.
 * @param {Site} site
 * @param {Date} date
 */
const starsShow = (site, date) => sunAt(site, date).alt < -STAR_SUN_ALT

/**
 * @param {string} id  as `brightObjects` gives it
 * @param {Site} site
 * @param {Date} date
 * @returns {BrightObject | null} where it is then, wherever that is. Null for an id there isn't.
 */
export function brightObjectAt(id, site, date) {
  if (id === 'moon') return { id, name: 'Moon', kind: 'moon', ...altAz(moonAt(site, date), site, date) }
  const star = BRIGHT_STARS.find((each) => each.id === id)
  return star ? { id, name: star.name, kind: 'star', ...altAz(star, site, date) } : null
}

/**
 * What a trace's north can be checked on now (D-46): the moon, then stars by brightness.
 * @param {Site} site
 * @param {Date} date
 * @param {import('./horizon.js').HorizonPoint[]} points  the tree line, sorted by direction
 * @returns {BrightObject[]}
 */
export function brightObjects(site, date, points) {
  const moon = moonAt(site, date)
  /** @type {BrightObject[]} */
  const up = []
  if (moon.lit >= MOON_MIN_LIT) up.push({ id: 'moon', name: 'Moon', kind: 'moon', ...altAz(moon, site, date) })
  if (starsShow(site, date)) {
    for (const star of BRIGHT_STARS) up.push({ id: star.id, name: star.name, kind: 'star', ...altAz(star, site, date) })
  }
  return up.filter(
    ({ az, alt }) => alt >= CHECK_MIN_ALT && alt <= CHECK_MAX_ALT && alt >= treeAltitude(points, az) + CHECK_CLEAR_DEG,
  )
}

/**
 * Why `brightObjects` has nothing to give.
 * @param {Site} site
 * @param {Date} date
 * @returns {'daylight' | 'none-up'}
 */
export const whyNothing = (site, date) => (starsShow(site, date) ? 'none-up' : 'daylight')
