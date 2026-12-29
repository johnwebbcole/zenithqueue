/**
 * The cloud forecast, for someone who has turned it on (D-40): what is asked of the weather service,
 * and what its answer says of each night.
 */
import { nightOf } from './sky.js'

/** @typedef {{ lat: number, lon: number }} Place  a position in whole tenths of a degree, about 10 km */
/**
 * @typedef {Place & { fetched: number, first: number, cloud: (number | null)[] }} Forecast
 *   `cloud` has the cover in percent at each hour from `first`, or null for one missing. Times are in
 *   milliseconds since 1970.
 */
/** @typedef {Record<string, number | null>} Clouds
 *   The average cloud of each night in percent, by the evening's date. Null is a night with no
 *   forecast, and one that never gets dark is left out. */

const SERVICE = 'https://api.open-meteo.com/v1/forecast'
const KEY = 'zenithqueue.forecast'
const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS
/** How many days the service gives, from the start of today in Greenwich. */
export const FORECAST_DAYS = 16
/** A night with this average cloud or less counts as clear. */
export const CLEAR_PERCENT = 30
/** How many hours to keep from the answer before. */
const HOURS_KEPT = 24

/** Adding 0 turns -0 into 0. */
const tenth = (/** @type {number} */ degrees) => Math.round(degrees * 10) / 10 + 0

/**
 * @param {Place} site
 * @returns {Place} its position rounded to 0.1°, which is all that may leave the device (D-40)
 */
export const placeOf = ({ lat, lon }) => ({ lat: tenth(lat), lon: tenth(lon) })

/**
 * @param {Place | null} a
 * @param {Place | null} b
 * @returns {boolean}
 */
export const isSamePlace = (a, b) => a?.lat === b?.lat && a?.lon === b?.lon

/**
 * @param {Place} site  rounded here too, so that no caller can send an exact position
 * @returns {string} the address to ask. Everything but the position is the same for everyone.
 */
export function addressFor(site) {
  const { lat, lon } = placeOf(site)
  return `${SERVICE}?latitude=${lat}&longitude=${lon}&hourly=cloud_cover&forecast_days=${FORECAST_DAYS}&timeformat=unixtime&timezone=GMT`
}

/** @returns {value is number | null} */
const isCloud = (/** @type {unknown} */ value) =>
  value === null || (typeof value === 'number' && value >= 0 && value <= 100)

/** @returns {number | null} the cloud at a whole hour, or null where there is none */
const cloudAt = (/** @type {Forecast} */ { first, cloud }, /** @type {number} */ time) =>
  cloud[(time - first) / HOUR_MS] ?? null

/**
 * @param {any} answer  what the service sent
 * @param {Place} place  what was asked for
 * @param {number} fetched
 * @param {Forecast | null} [before]  the forecast it replaces. Its last day is kept: a new answer
 *   starts at midnight in Greenwich, which in America is after dusk, so tonight would lose its start.
 * @returns {Forecast | null} null when the answer isn't one for every hour in turn
 */
export function readForecast(answer, place, fetched, before = null) {
  const { time, cloud_cover: cloud } = answer?.hourly ?? {}
  if (!Array.isArray(time) || !Array.isArray(cloud) || !time.length || time.length !== cloud.length) return null
  const first = time[0] * 1000
  if (!Number.isInteger(first / HOUR_MS)) return null
  if (!time.every((at, i) => at * 1000 === first + i * HOUR_MS) || !cloud.every(isCloud)) return null
  const place10 = placeOf(place)
  if (!before || !isSamePlace(before, place10)) return { ...place10, fetched, first, cloud }
  const start = first - HOURS_KEPT * HOUR_MS
  const earlier = Array.from({ length: HOURS_KEPT }, (_, i) => cloudAt(before, start + i * HOUR_MS))
  return { ...place10, fetched, first: start, cloud: [...earlier, ...cloud] }
}

/**
 * @param {Forecast} forecast
 * @param {import('./sky.js').Night} night
 * @returns {number | null} the average cloud while it is dark, as a whole percent, or null when any
 *   hour of it is missing
 */
export function cloudOver(forecast, { start, end }) {
  // Each hour stands for the half hour either side of it.
  const last = Math.round(+end / HOUR_MS)
  let sum = 0
  let hours = 0
  for (let hour = Math.round(+start / HOUR_MS); hour <= last; hour++) {
    const cloud = cloudAt(forecast, hour * HOUR_MS)
    if (cloud === null) return null
    sum += cloud
    hours++
  }
  return Math.round(sum / hours)
}

/**
 * @param {number} cloud  in percent
 * @returns {boolean} whether a night with it is expected to be clear
 */
export const isClear = (cloud) => cloud <= CLEAR_PERCENT

/**
 * @param {Forecast | null} forecast
 * @param {string[]} dates  each evening's
 * @param {import('./sky.js').Site} site
 * @returns {Clouds}
 */
export function cloudsFor(forecast, dates, site) {
  /** @type {Clouds} */
  const clouds = {}
  for (const date of dates) {
    const night = nightOf(date, site)
    if (night) clouds[date] = forecast && cloudOver(forecast, night)
  }
  return clouds
}

/**
 * @param {string[]} dates  each evening's, in order
 * @param {number} now
 * @returns {boolean} whether a forecast fetched now could say anything about them. A day is allowed
 *   either side, since a date begins at another time at the site.
 */
export function inReach(dates, now) {
  const [first] = dates
  const last = dates.at(-1)
  if (!first || !last) return false
  return Date.parse(first) < now + FORECAST_DAYS * DAY_MS && Date.parse(last) + 2 * DAY_MS > now
}

/**
 * @param {number} then
 * @param {number} now
 * @returns {string} such as "3 hours ago"
 */
export function ageText(then, now) {
  const age = now - then
  const say = (/** @type {number} */ size, /** @type {string} */ unit) => {
    const count = Math.floor(age / size)
    return `${count} ${unit}${count === 1 ? '' : 's'} ago`
  }
  if (age < MINUTE_MS) return 'just now'
  if (age < HOUR_MS) return say(MINUTE_MS, 'minute')
  return age < 2 * DAY_MS ? say(HOUR_MS, 'hour') : say(DAY_MS, 'day')
}

/** @typedef {Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>} Store */

/**
 * @param {Store} store
 * @returns {Forecast | null} null when nothing usable is saved
 */
export function loadForecast(store) {
  try {
    const { lat, lon, fetched, first, cloud } = JSON.parse(store.getItem(KEY) ?? 'null') ?? {}
    const usable = [lat, lon, fetched, first].every(Number.isFinite) && Array.isArray(cloud) && cloud.every(isCloud)
    return usable ? { lat, lon, fetched, first, cloud } : null
  } catch {
    return null
  }
}

/**
 * Kept apart from the settings, so it goes in no backup. Without room for it, it lasts the visit.
 * @param {Store} store
 * @param {Forecast} forecast
 * @returns {void}
 */
export function saveForecast(store, forecast) {
  try {
    store.setItem(KEY, JSON.stringify(forecast))
  } catch {
    // An older one left there would come back at the next start with the right age.
  }
}

/**
 * @param {Store} store
 * @returns {void}
 */
export function forgetForecast(store) {
  try {
    store.removeItem(KEY)
  } catch {
    // A browser that refuses its storage never had one.
  }
}
