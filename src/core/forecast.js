/**
 * The cloud and temperature forecast, for someone who has turned it on (D-48): what is asked of the
 * weather service, and what its answer says of each night.
 */
import { MAX_DROP_C } from './settings.js'
import { nightOf } from './sky.js'

/** @typedef {{ lat: number, lon: number }} Place  a position in whole tenths of a degree, about 10 km */
/**
 * @typedef {Place & { fetched: number, first: number, cloud: (number | null)[], temperature?: (number | null)[] }} Forecast
 *   `cloud` has the cover in percent at each hour from `first`, or null for one missing, and
 *   `temperature` the °C at the same hours. One saved before temperatures were asked for has none.
 *   Times are in milliseconds since 1970.
 */
/** @typedef {{ dropC: number, dropNote: string }} Drop
 *   The temperature drop to count a night's frames with, in °C, and where it came from if not typed. */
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

/** To 0.1. Adding 0 turns -0 into 0. */
const tenth = (/** @type {number} */ degrees) => Math.round(degrees * 10) / 10 + 0

/**
 * @param {Place} site
 * @returns {Place} its position rounded to 0.1°, which is all of it that a weather service may be sent (D-48)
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
  return `${SERVICE}?latitude=${lat}&longitude=${lon}&hourly=cloud_cover,temperature_2m&forecast_days=${FORECAST_DAYS}&timeformat=unixtime&timezone=GMT`
}

/** @returns {value is number | null} */
const isCloud = (/** @type {unknown} */ value) =>
  value === null || (typeof value === 'number' && value >= 0 && value <= 100)

/** @returns {value is number | null} */
const isTemperature = (/** @type {unknown} */ value) => value === null || Number.isFinite(value)

/** @returns {value is (number | null)[]} whether there is a temperature, or null, for each of `hours` */
const areTemperatures = (/** @type {unknown} */ value, /** @type {number} */ hours) =>
  Array.isArray(value) && value.length === hours && value.every(isTemperature)

/**
 * @param {Forecast} forecast
 * @param {'cloud' | 'temperature'} what
 * @param {number} time  a whole hour
 * @returns {number | null} null where there is none
 */
const valueAt = (forecast, what, time) => forecast[what]?.[(time - forecast.first) / HOUR_MS] ?? null

/**
 * @param {Forecast} forecast
 * @param {'cloud' | 'temperature'} what
 * @param {import('./sky.js').Night} night
 * @returns {number[] | null} its value at each hour of the dark, or null when any is missing
 */
function valuesOver(forecast, what, { start, end }) {
  // Each hour stands for the half hour either side of it.
  const last = Math.round(+end / HOUR_MS)
  const values = []
  for (let hour = Math.round(+start / HOUR_MS); hour <= last; hour++) {
    const value = valueAt(forecast, what, hour * HOUR_MS)
    if (value === null) return null
    values.push(value)
  }
  return values
}

/**
 * @param {any} answer  what the service sent
 * @param {Place} place  what was asked for
 * @param {number} fetched
 * @param {Forecast | null} [before]  the forecast it replaces. Its last day is kept: a new answer
 *   starts at midnight in Greenwich, which in America is after dusk, so tonight would lose its start.
 * @returns {Forecast | null} null when the answer isn't one for every hour in turn
 */
export function readForecast(answer, place, fetched, before = null) {
  const { time, cloud_cover: cloud, temperature_2m: degrees } = answer?.hourly ?? {}
  if (!Array.isArray(time) || !Array.isArray(cloud) || !time.length || time.length !== cloud.length) return null
  const first = time[0] * 1000
  if (!Number.isInteger(first / HOUR_MS)) return null
  if (!time.every((at, i) => at * 1000 === first + i * HOUR_MS) || !cloud.every(isCloud)) return null
  // The cloud is good without them. Nulls, not nothing, since they were asked for: see `loadForecast`.
  const temperature = areTemperatures(degrees, time.length) ? degrees : time.map(() => null)
  const place10 = placeOf(place)
  if (!before || !isSamePlace(before, place10)) return { ...place10, fetched, first, cloud, temperature }
  const start = first - HOURS_KEPT * HOUR_MS
  const earlier = (/** @type {'cloud' | 'temperature'} */ what) =>
    Array.from({ length: HOURS_KEPT }, (_, i) => valueAt(before, what, start + i * HOUR_MS))
  return {
    ...place10,
    fetched,
    first: start,
    cloud: [...earlier('cloud'), ...cloud],
    temperature: [...earlier('temperature'), ...temperature],
  }
}

/**
 * @param {Forecast} forecast
 * @param {import('./sky.js').Night} night
 * @returns {number | null} the average cloud while it is dark, as a whole percent, or null when any
 *   hour of it is missing
 */
export function cloudOver(forecast, night) {
  const clouds = valuesOver(forecast, 'cloud', night)
  return clouds && Math.round(clouds.reduce((sum, cloud) => sum + cloud, 0) / clouds.length)
}

/**
 * @param {Forecast} forecast
 * @param {import('./sky.js').Night} night
 * @returns {number | null} the largest fall in °C from any hour of the dark to a later one, to 0.1, or
 *   null when any hour of it is missing
 */
export function dropOver(forecast, night) {
  const degrees = valuesOver(forecast, 'temperature', night)
  if (!degrees) return null
  let warmest = -Infinity
  let fall = 0
  for (const now of degrees) {
    warmest = Math.max(warmest, now)
    fall = Math.max(fall, warmest - now)
  }
  return Math.min(MAX_DROP_C, tenth(fall))
}

/**
 * The drop every screen counts a night's frames with: the one typed, else the forecast's, else 0.
 * @param {{
 *   typed: number | undefined,
 *   on: boolean,
 *   forecast: Forecast | null,
 *   night: import('./sky.js').Night | null,
 *   from?: Date | null,
 *   now: number,
 * }} known  `on` is whether the forecast is turned on. `from` is when the night was replanned, if it
 *   was: only the drop still to come then counts.
 * @returns {Drop}
 */
export function nightDrop({ typed, on, forecast, night, from = null, now }) {
  if (typed !== undefined) return { dropC: typed, dropNote: '' }
  if (!on) return { dropC: 0, dropNote: '' }
  const left = night && from && from > night.start ? { ...night, start: from } : night
  const dropC = forecast && left ? dropOver(forecast, left) : null
  if (!forecast || dropC === null) return { dropC: 0, dropNote: 'No forecast' }
  return { dropC, dropNote: `From the forecast, fetched ${ageText(forecast.fetched, now)}` }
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
 * @returns {Forecast | null} null when nothing usable is saved. Without `temperature` when that was
 *   never asked for, or is damaged.
 */
export function loadForecast(store) {
  try {
    const { lat, lon, fetched, first, cloud, temperature } = JSON.parse(store.getItem(KEY) ?? 'null') ?? {}
    const usable = [lat, lon, fetched, first].every(Number.isFinite) && Array.isArray(cloud) && cloud.every(isCloud)
    if (!usable) return null
    return { lat, lon, fetched, first, cloud, ...(areTemperatures(temperature, cloud.length) && { temperature }) }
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
