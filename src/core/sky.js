import {
  Body,
  EquatorFromVector,
  HorizonFromVector,
  MakeTime,
  Observer,
  RotateVector,
  Rotation_EQJ_EQD,
  Rotation_EQJ_HOR,
  SearchAltitude,
  SearchRiseSet,
  SiderealTime,
  Spherical,
  VectorFromSphere,
} from 'astronomy-engine'
import { treeAltitude } from './horizon.js'

/** @typedef {{ name: string, lat: number, lon: number, elevM: number, tz: string }} Site */
/** @typedef {{ ra: number, dec: number }} SkyPosition degrees, J2000 */
/** @typedef {{ start: Date, end: Date }} Night */
/** @typedef {{ time: Date, alt: number, az: number }} TrackPoint */
/** @typedef {'trees' | 'low' | 'dawn' | 'moon'} EndReason */
/**
 * @typedef {object} ClearWindow
 * @property {Date} start  the first clear step
 * @property {Date} end  the last clear step, always after start: nothing is known to be clear past it
 * @property {number} minutes  from start to end, so at least STEP_MINUTES
 * @property {EndReason} endsBecause
 */

export const STEP_MINUTES = 5
const DARK_SUN_ALTITUDE = -18
const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
/** The sky turns once in a little under a day, so a sidereal hour is shorter than an hour. */
const SIDEREAL_HOUR_MS = HOUR_MS / 1.00273791

/** @param {Site} site */
const observerAt = (site) => new Observer(site.lat, site.lon, site.elevM)

/**
 * How far a zone's clock is ahead of UTC at an instant on a whole second.
 * @param {number} instant milliseconds since 1970
 * @param {string} timeZone
 */
function zoneOffset(instant, timeZone) {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hourCycle: 'h23',
  })
  const part = Object.fromEntries(format.formatToParts(instant).map(({ type, value }) => [type, Number(value)]))
  const { year = 0, month = 1, day = 1, hour = 0, minute = 0, second = 0 } = part
  // Date.UTC would read years 0 to 99 as 1900 to 1999, so the year is set separately.
  const clock = new Date(Date.UTC(2000, 0, 1, hour, minute, second))
  return clock.setUTCFullYear(year, month - 1, day) - instant
}

/**
 * The instant the clock at the site reads a time on a date.
 * @param {string} isoDate YYYY-MM-DD
 * @param {'00:00' | '12:00'} time
 * @param {string} timeZone
 */
function localTime(isoDate, time, timeZone) {
  const wallClock = Date.parse(`${isoDate}T${time}:00Z`)
  // The first guess can fall across a clock change from that time, so take the offset again there.
  const guess = wallClock - zoneOffset(wallClock, timeZone)
  return new Date(wallClock - zoneOffset(guess, timeZone))
}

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
 * When a target crosses the meridian at its highest, which is when the mount has to flip. For a
 * target that never sets, the lower crossing is left out.
 *
 * This is worked out from sidereal time, not searched for: a fixed target's hour angle grows at a
 * steady rate, so it reaches 0 at a time that can be calculated.
 * @param {SkyPosition} target
 * @param {Site} site
 * @param {Night} night
 * @returns {Date | null} null when it doesn't cross in the night
 */
export function meridianCrossing(target, site, night) {
  const time = MakeTime(night.start)
  const vector = VectorFromSphere(new Spherical(target.dec, target.ra, 1), time)
  const { ra } = EquatorFromVector(RotateVector(Rotation_EQJ_EQD(time), vector))
  const hourAngle = SiderealTime(time) + site.lon / 15 - ra
  const hoursToGo = ((-hourAngle % 24) + 24) % 24
  const crossing = new Date(Math.round(+night.start + hoursToGo * SIDEREAL_HOUR_MS))
  return crossing <= night.end ? crossing : null
}

/**
 * The astronomically dark part of the night that begins on a local date.
 * @param {string} isoDate YYYY-MM-DD, the evening's date at the site
 * @param {Site} site
 * @returns {Night | null} null when the sun never gets 18° below the horizon
 */
export function nightOf(isoDate, site) {
  // The site's clock decides the date. Longitude alone can be a day out near the date line.
  const noon = localTime(isoDate, '12:00', site.tz)
  const observer = observerAt(site)
  const dusk = SearchAltitude(Body.Sun, observer, -1, noon, 1, DARK_SUN_ALTITUDE)
  if (!dusk) return null
  const dawn = SearchAltitude(Body.Sun, observer, +1, dusk, 1, DARK_SUN_ALTITUDE)
  return dawn ? { start: dusk.date, end: dawn.date } : null
}

/**
 * @param {string} isoDate YYYY-MM-DD, at the site
 * @param {Site} site
 * @returns {Date | null} the first sunrise in the day from midnight, or null when there is none
 */
export function sunriseOn(isoDate, site) {
  const midnight = localTime(isoDate, '00:00', site.tz)
  return SearchRiseSet(Body.Sun, observerAt(site), +1, midnight, 1)?.date ?? null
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
 * The stretches when a target is above both the tree line and the altitude floor. A single clear
 * step between blocked ones lasts no time, so it is not a stretch.
 *
 * `moonAllows` can refuse more steps. It is asked only about steps that are otherwise clear.
 * @param {TrackPoint[]} track
 * @param {import('./horizon.js').HorizonPoint[]} trees
 * @param {{ minAltDeg: number, marginDeg: number }} limits
 * @param {(time: Date) => boolean} [moonAllows]
 * @returns {ClearWindow[]}
 */
export function clearWindows(track, trees, limits, moonAllows = () => true) {
  /** @type {ClearWindow[]} */
  const windows = []
  /** @type {Date | null} */
  let start = null
  /** @type {Date | null} */
  let last = null

  /** @param {EndReason} endsBecause */
  const close = (endsBecause) => {
    if (start && last && last > start) {
      windows.push({ start, end: last, minutes: (+last - +start) / MINUTE_MS, endsBecause })
    }
    start = null
  }

  for (const { time, alt, az } of track) {
    if (alt < limitAlt(trees, az, limits)) {
      close(alt < treeAltitude(trees, az) + limits.marginDeg ? 'trees' : 'low')
    } else if (!moonAllows(time)) {
      close('moon')
    } else {
      start ??= time
      last = time
    }
  }
  close('dawn')
  return windows
}
