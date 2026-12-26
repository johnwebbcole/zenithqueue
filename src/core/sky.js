import {
  Body,
  HorizonFromVector,
  MakeTime,
  Observer,
  RotateVector,
  Rotation_EQJ_HOR,
  SearchAltitude,
  Spherical,
  VectorFromSphere,
} from 'astronomy-engine'
import { treeAltitude } from './horizon.js'

/** @typedef {{ name: string, lat: number, lon: number, elevM: number, tz: string }} Site */
/** @typedef {{ ra: number, dec: number }} SkyPosition degrees, J2000 */
/** @typedef {{ start: Date, end: Date }} Night */
/** @typedef {{ time: Date, alt: number, az: number }} TrackPoint */
/** @typedef {'trees' | 'low' | 'dawn'} EndReason */
/** @typedef {{ start: Date, end: Date, minutes: number, endsBecause: EndReason }} ClearWindow */

export const STEP_MINUTES = 5
const DARK_SUN_ALTITUDE = -18
const MINUTE_MS = 60_000

/** @param {Site} site */
const observerAt = (site) => new Observer(site.lat, site.lon, site.elevM)

/**
 * Where a J2000 position sits in the sky, corrected for precession and refraction.
 * @param {SkyPosition} target
 * @param {Site} site
 * @param {Date} date
 * @returns {{ alt: number, az: number }}
 */
export function altAz(target, site, date) {
  const time = MakeTime(date)
  const vector = VectorFromSphere(new Spherical(target.dec, target.ra, 1), time)
  const local = HorizonFromVector(RotateVector(Rotation_EQJ_HOR(time, observerAt(site)), vector), 'normal')
  return { alt: local.lat, az: local.lon }
}

/**
 * The astronomically dark part of the night that begins on a local date.
 * @param {string} isoDate YYYY-MM-DD, the evening's date at the site
 * @param {Site} site
 * @returns {Night | null} null when the sun never gets 18° below the horizon
 */
export function nightOf(isoDate, site) {
  // Mean solar noon at the site, so the search never starts in the previous night.
  const noon = new Date(Date.parse(`${isoDate}T12:00:00Z`) - (site.lon / 15) * 3600_000)
  const observer = observerAt(site)
  const dusk = SearchAltitude(Body.Sun, observer, -1, noon, 1, DARK_SUN_ALTITUDE)
  if (!dusk) return null
  const dawn = SearchAltitude(Body.Sun, observer, +1, dusk, 1, DARK_SUN_ALTITUDE)
  return dawn ? { start: dusk.date, end: dawn.date } : null
}

/**
 * Altitude and direction at every step from start to end. Steps fall on round clock times.
 * @param {SkyPosition} target
 * @param {Site} site
 * @param {Date} start
 * @param {Date} end
 * @returns {TrackPoint[]}
 */
export function trackTarget(target, site, start, end) {
  const step = STEP_MINUTES * MINUTE_MS
  /** @type {TrackPoint[]} */
  const track = []
  for (let t = Math.ceil(+start / step) * step; t <= +end; t += step) {
    const time = new Date(t)
    track.push({ time, ...altAz(target, site, time) })
  }
  return track
}

/**
 * The lowest altitude that is clear in a compass direction: the trees there plus the margin,
 * or the altitude floor when that is higher.
 * @param {import('./horizon.js').HorizonPoint[]} trees
 * @param {number} az
 * @param {{ minAltDeg: number, marginDeg: number }} limits
 */
export function limitAlt(trees, az, { minAltDeg, marginDeg }) {
  return Math.max(treeAltitude(trees, az) + marginDeg, minAltDeg)
}

/**
 * The stretches when a target is above both the tree line and the altitude floor.
 * @param {TrackPoint[]} track
 * @param {import('./horizon.js').HorizonPoint[]} trees
 * @param {{ minAltDeg: number, marginDeg: number }} limits
 * @returns {ClearWindow[]}
 */
export function clearWindows(track, trees, limits) {
  /** @type {ClearWindow[]} */
  const windows = []
  /** @type {Date | null} */
  let start = null
  /** @type {Date | null} */
  let last = null

  /** @param {EndReason} endsBecause */
  const close = (endsBecause) => {
    if (start && last) {
      windows.push({ start, end: last, minutes: (+last - +start) / MINUTE_MS, endsBecause })
    }
    start = null
  }

  for (const { time, alt, az } of track) {
    if (alt >= limitAlt(trees, az, limits)) {
      start ??= time
      last = time
    } else {
      close(alt < treeAltitude(trees, az) + limits.marginDeg ? 'trees' : 'low')
    }
  }
  close('dawn')
  return windows
}
