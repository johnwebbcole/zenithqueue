/**
 * The cloud, haze and temperature forecast, for someone who has turned it on (D-49): what is asked of
 * the weather service, and what its answers say of each night.
 */
import { MAX_DROP_C } from './settings.js'
import { nightOf } from './sky.js'

/** @typedef {{ lat: number, lon: number }} Place  a position in whole tenths of a degree, about 10 km */
/**
 * @typedef {Place & {
 *   fetched: number,
 *   first: number,
 *   cloud: (number | null)[],
 *   temperature?: (number | null)[],
 *   haze?: (number | null)[],
 *   hazeFetched?: number,
 * }} Forecast
 *   `cloud` has the cover in percent at each hour from `first`, or null for one missing. At the same
 *   hours, `temperature` has the °C and `haze` the aerosol optical depth at 550 nm. One saved before
 *   either was asked for lacks it. `hazeFetched` is when the haze came, which is earlier than `fetched`
 *   after its request failed, and absent when none ever came. Times are in milliseconds since 1970.
 */
/** @typedef {'good' | 'fair' | 'poor'} Band  for imaging, so little cloud is good */
/** @typedef {{ from: number, to: number, text: string, band: Band | 'cloudy' | null }} SkyCell
 *   One hour of a night. `from` and `to` are shares of the way from dark to dawn. With no forecast for
 *   the hour, `text` is '' and `band` null. `cloudy` is an hour whose seeing clouds hide. */
/** @typedef {{ label: string, cells: SkyCell[], summary: string }} SkyRow
 *   `summary` says the same in words, to follow the label. A row with no forecast at all has no cells,
 *   and its summary says why. */
/** @typedef {{ rows: SkyRow[], note: string }} SkyRows  `note` is how old the forecast is */
/** @typedef {{ dropC: number, dropNote: string }} Drop
 *   The temperature drop to count a night's frames with, in °C, and where it came from if not typed. */
/** @typedef {Record<string, number | null>} Clouds
 *   The average cloud of each night in percent, by the evening's date. Null is a night with no
 *   forecast, and one that never gets dark is left out. */

const SERVICE = 'https://api.open-meteo.com/v1/forecast'
const HAZE_SERVICE = 'https://air-quality-api.open-meteo.com/v1/air-quality'
const KEY = 'zenithqueue.forecast'
const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS
/** How many days the service gives, from the start of today in Greenwich. */
export const FORECAST_DAYS = 16
/** A night with this average cloud or less counts as clear. */
export const CLEAR_PERCENT = 30
/** The most cloud in an hour that is only partly cloudy, in percent. More is cloudy. */
const PARTLY_PERCENT = 70
/** How many days of haze to ask for. The service takes no more, and has values for about the first five. */
const HAZE_DAYS = 7
const HAZE_REACH_DAYS = 5
/** Magnitudes of a star's light that clean air and ozone take, straight overhead. An estimate. */
const CLEAN_AIR_LOSS = 0.13
/** Magnitudes taken by haze of optical depth 1: 2.5 times the base-10 logarithm of e. */
const LOSS_PER_DEPTH = 1.086
/** The most light lost, in magnitudes, with a transparency still called good, and then fair. */
const GOOD_LOSS = 0.3
const FAIR_LOSS = 0.5
/** How many hours to keep from the answer before. */
const HOURS_KEPT = 24

/** To 0.1. Adding 0 turns -0 into 0. */
const tenth = (/** @type {number} */ degrees) => Math.round(degrees * 10) / 10 + 0

/**
 * @param {Place} site
 * @returns {Place} its position rounded to 0.1°, which is all of it that a weather service may be sent (D-49)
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

/**
 * @param {Place} site  rounded here too, as for `addressFor`
 * @returns {string} the address to ask for haze: another of the same service's
 */
export function hazeAddressFor(site) {
  const { lat, lon } = placeOf(site)
  return `${HAZE_SERVICE}?latitude=${lat}&longitude=${lon}&hourly=aerosol_optical_depth&forecast_days=${HAZE_DAYS}&timeformat=unixtime&timezone=GMT`
}

/** @returns {value is number | null} */
const isCloud = (/** @type {unknown} */ value) =>
  value === null || (typeof value === 'number' && value >= 0 && value <= 100)

/** @returns {value is number | null} */
const isTemperature = (/** @type {unknown} */ value) => value === null || Number.isFinite(value)

/** @returns {value is (number | null)[]} whether there is a temperature, or null, for each of `hours` */
const areTemperatures = (/** @type {unknown} */ value, /** @type {number} */ hours) =>
  Array.isArray(value) && value.length === hours && value.every(isTemperature)

/** @returns {value is number | null} */
const isDepth = (/** @type {unknown} */ value) => value === null || (typeof value === 'number' && value >= 0)

/** @returns {value is (number | null)[]} whether there is an optical depth, or null, for each of `hours` */
const areDepths = (/** @type {unknown} */ value, /** @type {number} */ hours) =>
  Array.isArray(value) && value.length === hours && value.every(isDepth)

/**
 * @param {unknown} time  an answer's times, in seconds
 * @returns {number | null} the first in milliseconds, or null unless they are every hour in turn
 */
function firstOf(time) {
  if (!Array.isArray(time) || !time.length) return null
  const first = time[0] * 1000
  const hourly = Number.isInteger(first / HOUR_MS) && time.every((at, i) => at * 1000 === first + i * HOUR_MS)
  return hourly ? first : null
}

/**
 * @param {Forecast} forecast
 * @param {'cloud' | 'temperature' | 'haze'} what
 * @param {number} time  a whole hour
 * @returns {number | null} null where there is none
 */
const valueAt = (forecast, what, time) => forecast[what]?.[(time - forecast.first) / HOUR_MS] ?? null

/**
 * @param {import('./sky.js').Night} night
 * @returns {number[]} the whole hours that stand for it, each for the half hour either side of it
 */
export function hoursOf({ start, end }) {
  const first = Math.round(+start / HOUR_MS)
  return Array.from({ length: Math.round(+end / HOUR_MS) - first + 1 }, (_, i) => (first + i) * HOUR_MS)
}

/**
 * @param {Forecast} forecast
 * @param {'cloud' | 'temperature'} what
 * @param {import('./sky.js').Night} night
 * @returns {number[] | null} its value at each hour of the dark, or null when any is missing
 */
function valuesOver(forecast, what, night) {
  const values = []
  for (const hour of hoursOf(night)) {
    const value = valueAt(forecast, what, hour)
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
  const first = firstOf(time)
  if (first === null || !Array.isArray(cloud) || time.length !== cloud.length || !cloud.every(isCloud)) return null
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
 * @param {any} answer  what the service sent for haze, or null when it sent nothing usable
 * @param {Forecast | null} [before]  the forecast it replaces. Its haze is kept for the hours before
 *   the answer starts, or for every hour when there is no answer.
 * @returns {Forecast} with haze at the cloud's hours. Nulls, not nothing, where there is none, since it
 *   was asked for: see `loadForecast`.
 */
export function withHaze(forecast, answer, before = null) {
  const { time, aerosol_optical_depth: depths } = answer?.hourly ?? {}
  const first = firstOf(time)
  const read = first !== null && areDepths(depths, time.length) ? { first, depths } : null
  const kept = before && isSamePlace(before, forecast) ? before : null
  const hazeFetched = read ? forecast.fetched : kept?.hazeFetched
  const haze = forecast.cloud.map((_, i) => {
    const at = forecast.first + i * HOUR_MS
    // By time, since the two answers can start on different days.
    if (read && at >= read.first) return read.depths[(at - read.first) / HOUR_MS] ?? null
    return kept && valueAt(kept, 'haze', at)
  })
  return { ...forecast, haze, ...(hazeFetched !== undefined && { hazeFetched }) }
}

/**
 * How much of a star's light gets through straight overhead with no cloud.
 * @param {number} depth  the haze's optical depth at 550 nm
 * @returns {{ percent: number, band: Band }}
 */
export function transparencyOf(depth) {
  const loss = LOSS_PER_DEPTH * depth + CLEAN_AIR_LOSS
  const band = loss <= GOOD_LOSS ? 'good' : loss <= FAIR_LOSS ? 'fair' : 'poor'
  return { percent: Math.round(100 * 10 ** (-0.4 * loss)), band }
}

/** @returns {{ percent: number, band: Band }} */
const cloudiness = (/** @type {number} */ cloud) => ({
  percent: Math.round(cloud),
  band: isClear(cloud) ? 'good' : cloud <= PARTLY_PERCENT ? 'fair' : 'poor',
})

/**
 * @param {Forecast} forecast
 * @param {'cloud' | 'haze'} what
 * @param {import('./sky.js').Night} night
 * @returns {string} why it has nothing for the night
 */
function whyNone(forecast, what, night) {
  const known = (forecast[what] ?? []).findLastIndex((value) => value !== null)
  if (known < 0) return `no ${what} has been fetched yet`
  if (+night.start > forecast.first + known * HOUR_MS) {
    // Not "ahead", which would be wrong of an old one held with no connection.
    return what === 'haze'
      ? `haze ends about ${HAZE_REACH_DAYS} days after it is fetched`
      : `it ends ${FORECAST_DAYS} days after it is fetched`
  }
  if (+night.end < forecast.first) return 'the one fetched starts after this night'
  return 'this night is missing from it'
}

/** "20%", or "5 to 40%". */
function percentRange(/** @type {number[]} */ percents) {
  const least = Math.min(...percents)
  const most = Math.max(...percents)
  return least === most ? `${most}%` : `${least} to ${most}%`
}

/** "good", or "good to poor", the best first. */
function bandRange(/** @type {Band[]} */ bands) {
  const found = /** @type {const} */ (['good', 'fair', 'poor']).filter((band) => bands.includes(band))
  return found.length > 1 ? `${found[0]} to ${found.at(-1)}` : `${found[0]}`
}

/**
 * @param {import('./sky.js').Night} night
 * @returns {{ at: number, from: number, to: number }[]} its hours, and the shares of the way from dark
 *   to dawn that each one's cell runs between
 */
export function cellHours(night) {
  const start = +night.start
  const share = (/** @type {number} */ time) => Math.min(1, Math.max(0, (time - start) / (+night.end - start)))
  return (
    hoursOf(night)
      .map((at) => ({ at, from: share(at - HOUR_MS / 2), to: share(at + HOUR_MS / 2) }))
      // Dawn at exactly half past leaves the next hour nothing.
      .filter(({ from, to }) => to > from)
  )
}

/** @returns {SkyRow} */
function skyRow(
  /** @type {import('./sky.js').Night} */ night,
  /** @type {string} */ label,
  /** @type {(time: number) => number | null} */ valueAt,
  /** @type {string} */ none,
  /** @type {typeof transparencyOf} */ read,
  /** @type {(known: ReturnType<typeof transparencyOf>[]) => string} */ say,
) {
  const hours = cellHours(night)
  const values = hours.map(({ at }) => valueAt(at))
  const known = values.filter((value) => value !== null).map(read)
  if (!known.length) return { label, cells: [], summary: none }
  const cells = hours.map(({ from, to }, i) => {
    const value = values[i] ?? null
    const { percent, band } = value === null ? { percent: '', band: null } : read(value)
    return { from, to, text: `${percent}`, band }
  })
  const missing = known.length < cells.length ? ', no forecast for part of the night' : ''
  return { label, cells, summary: say(known) + missing }
}

/**
 * The cloud through a night, wherever it came from.
 * @param {import('./sky.js').Night} night
 * @param {(time: number) => number | null} valueAt  in percent for a whole hour, or null with none
 * @param {string} none  what to say with no value for any hour
 * @returns {SkyRow}
 */
export const cloudRow = (night, valueAt, none) =>
  skyRow(night, 'Cloud', valueAt, none, cloudiness, (known) => percentRange(known.map(({ percent }) => percent)))

/**
 * The cloud and the transparency through a night, to go under a chart of it. Only for looking at:
 * scores and plans don't use them (D-23, D-43).
 * @param {Forecast} forecast
 * @param {import('./sky.js').Night} night
 * @param {number} now
 * @returns {SkyRows}
 */
export function skyOver(forecast, night, now) {
  const at = (/** @type {'cloud' | 'haze'} */ what) => (/** @type {number} */ time) => valueAt(forecast, what, time)
  const none = (/** @type {'cloud' | 'haze'} */ what) => `No forecast: ${whyNone(forecast, what, night)}`
  const { fetched, hazeFetched = fetched } = forecast
  const older = hazeFetched < fetched ? `, and its haze ${ageText(hazeFetched, now)}` : ''
  return {
    rows: [
      cloudRow(night, at('cloud'), none('cloud')),
      skyRow(night, 'Transparency', at('haze'), none('haze'), transparencyOf, (known) => {
        return `${bandRange(known.map(({ band }) => band))}, ${percentRange(known.map(({ percent }) => percent))}`
      }),
    ],
    note: `Forecast fetched ${ageText(fetched, now)}${older}.`,
  }
}

/**
 * @param {SkyRows | null} sky  the cloud and transparency, or null with none held
 * @param {SkyRow} row
 * @param {number | null} fetched  when the row's values came, or null with none
 * @param {number} now
 * @returns {SkyRows} with the seeing under the rest, and its age, since it is fetched less often
 */
export function withSeeing(sky, row, fetched, now) {
  const age = fetched === null ? '' : `Seeing fetched ${ageText(fetched, now)}.`
  return { rows: [...(sky?.rows ?? []), row], note: [sky?.note, age].filter(Boolean).join(' ') }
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
 * @returns {Forecast | null} null when nothing usable is saved. Without `temperature` or `haze` when
 *   that was never asked for, or is damaged.
 */
export function loadForecast(store) {
  try {
    const { lat, lon, fetched, first, cloud, temperature, haze, hazeFetched } = JSON.parse(store.getItem(KEY) ?? 'null') ?? {}
    const usable = [lat, lon, fetched, first].every(Number.isFinite) && Array.isArray(cloud) && cloud.every(isCloud)
    if (!usable) return null
    return {
      ...{ lat, lon, fetched, first, cloud },
      ...(areTemperatures(temperature, cloud.length) && { temperature }),
      ...(areDepths(haze, cloud.length) && { haze, ...(Number.isFinite(hazeFetched) && { hazeFetched }) }),
    }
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
