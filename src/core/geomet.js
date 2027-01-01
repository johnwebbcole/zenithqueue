/**
 * Canada's seeing forecast, for someone who has agreed to it (D-49): which hours to ask for, what is
 * sent, and what the answers say. It answers for one hour at a time.
 */
import { hoursOf, placeOf } from './forecast.js'
import { SEEING_NONE, isSeeingValue, seeingRow } from './seeing.js'

/** @typedef {import('./forecast.js').Place} Place */
/** @typedef {import('./sky.js').Night} Night */
/**
 * What is held for one place. Times are in milliseconds since 1970.
 * @typedef {Place & {
 *   hours: Record<number, { value: number, fetched: number }>,
 *   run?: number,
 *   outside?: number,
 * }} HeldSeeing
 *   `hours` is by the whole hour, `run` is when the model that gave the last answer started, and
 *   `outside` is when the service last said that it doesn't cover the place.
 */

const SERVICE = 'https://geo.weather.gc.ca/geomet'
const LAYER = 'RDPS_10km_SeeingIndex'
const KEY = 'zenithqueue.seeing'
const HOUR_MS = 60 * 60_000
/** How often the model runs, so how long an answer is good for. */
const RUN_MS = 6 * HOUR_MS
/** How far a run goes from its start. */
const REACH_MS = 84 * HOUR_MS
/** How long a run surely takes to be published. One was out within 5 hours. */
const DELAY_MS = 6 * HOUR_MS
/** How long to keep an hour once it is past, so that a night keeps its start. */
const KEPT_MS = 24 * HOUR_MS

/**
 * @param {Place} place
 * @returns {HeldSeeing} nothing yet
 */
export const noSeeing = (place) => ({ ...placeOf(place), hours: {} })

/**
 * @param {Place} site  rounded here too, so that no caller can send an exact position
 * @param {number} time  a whole hour
 * @returns {string} the address to ask. The box around the rounded position is in tenths as well.
 */
export function seeingAddressFor(site, time) {
  const { lat, lon } = placeOf(site)
  // Adding 0 turns -0 into 0.
  const tenths = [lat - 0.1, lon - 0.1, lat + 0.1, lon + 0.1].map((side) => (Math.round(side * 10) / 10 + 0).toFixed(1))
  const hour = `${new Date(time).toISOString().slice(0, 19)}Z`
  return (
    `${SERVICE}?service=WMS&version=1.3.0&request=GetFeatureInfo&layers=${LAYER}&query_layers=${LAYER}&styles=` +
    `&crs=EPSG:4326&bbox=${tenths.join(',')}&width=3&height=3&i=1&j=1&info_format=application/json&time=${hour}`
  )
}

/**
 * @param {any} answer  what the service sent
 * @param {number} time  the hour asked for
 * @returns {{ value: number, run: number } | 'outside' | null} null when it can't be used
 */
export function readSeeing(answer, time) {
  if (typeof answer !== 'object' || answer === null || Array.isArray(answer)) return null
  if (!Object.keys(answer).length) return 'outside'
  const { value, time: hour, dim_reference_time: started } = answer.features?.[0]?.properties ?? {}
  const run = Date.parse(started)
  return isSeeingValue(value) && Date.parse(hour) === time && Number.isFinite(run) ? { value, run } : null
}

/** A time still to come means the device's clock was wrong. */
const isFresh = (/** @type {number | undefined} */ fetched, /** @type {number} */ now) =>
  fetched !== undefined && now >= fetched && now - fetched < RUN_MS

/**
 * @param {number} hour  a whole one, which stands for the half hour either side of it
 * @param {number} now
 * @returns {boolean}
 */
export const isOver = (hour, now) => hour + HOUR_MS / 2 <= now

/** @returns {number} the last hour there is a forecast for: the held run's end, else the least it could be */
function endOf(/** @type {Pick<HeldSeeing, 'hours' | 'run'>} */ { hours, run }, /** @type {number} */ now) {
  const known = run !== undefined && Object.values(hours).some(({ fetched }) => isFresh(fetched, now))
  return (known ? run : Math.floor((now - DELAY_MS) / RUN_MS) * RUN_MS) + REACH_MS
}

/**
 * @param {Night} night
 * @param {HeldSeeing} held
 * @param {number} now
 * @returns {number[]} the dark hours still to come that are in reach and not held, or held too long.
 *   With none, there is nothing to ask.
 */
export function dueHours(night, held, now) {
  if (isFresh(held.outside, now)) return []
  const end = endOf(held, now)
  return hoursOf(night).filter((hour) => !isOver(hour, now) && hour <= end && !isFresh(held.hours[hour]?.fetched, now))
}

/**
 * What else to ask for, once a first answer has named the run.
 * @param {Night} night
 * @param {HeldSeeing} held  with that answer in it
 * @param {number} now
 * @returns {number[]} the hours due, then those already over that were never fetched. The run has none
 *   before its first hour, and asking for one would be refused.
 */
export function restHours(night, held, now) {
  const { run = Infinity, hours } = held
  const missed = hoursOf(night).filter((hour) => isOver(hour, now) && hour > run && !hours[hour])
  return [...dueHours(night, held, now), ...missed]
}

/**
 * @param {HeldSeeing} held
 * @param {number} hour
 * @param {{ value: number, run: number }} answer
 * @param {number} now
 * @returns {HeldSeeing} with that hour's answer, and without those long past
 */
export function withHour({ lat, lon, hours }, hour, { value, run }, now) {
  const kept = Object.entries({ ...hours, [hour]: { value, fetched: now } }).filter(([at]) => Number(at) >= now - KEPT_MS)
  return { lat, lon, run, hours: Object.fromEntries(kept) }
}

/**
 * @param {Night} night
 * @param {HeldSeeing | null} held
 * @param {{ asking: boolean, failure: 'connection' | 'answer' | null, now: number }} state  how the last try went
 * @returns {{ row: import('./forecast.js').SkyRow, fetched: number | null }} the row to show, and when
 *   the oldest of it was fetched
 */
export function seeingOver(night, held, { asking, failure, now }) {
  const hours = hoursOf(night)
  const times = hours.flatMap((hour) => held?.hours[hour]?.fetched ?? [])
  const why = () => {
    if (held?.outside !== undefined) return SEEING_NONE.outside
    const next = hours.find((hour) => !isOver(hour, now))
    if (next === undefined) return SEEING_NONE.over
    if (next > endOf(held ?? { hours: {} }, now)) return SEEING_NONE.far
    if (asking) return SEEING_NONE.asking
    return SEEING_NONE[failure ?? 'unasked']
  }
  return {
    row: seeingRow(night, (hour) => held?.hours[hour]?.value ?? null, why()),
    fetched: times.length ? Math.min(...times) : null,
  }
}

/** @typedef {import('./forecast.js').Store} Store */

/**
 * @param {Store} store
 * @returns {HeldSeeing | null} null when nothing usable is saved. Damaged hours are left out.
 */
export function loadSeeing(store) {
  try {
    const { lat, lon, hours, run, outside } = JSON.parse(store.getItem(KEY) ?? 'null') ?? {}
    if (![lat, lon].every(Number.isFinite) || typeof hours !== 'object' || hours === null) return null
    const usable = Object.entries(hours).filter(
      ([hour, held]) => Number.isFinite(Number(hour)) && isSeeingValue(held?.value) && Number.isFinite(held.fetched),
    )
    return {
      ...{ lat, lon, hours: Object.fromEntries(usable) },
      ...(Number.isFinite(run) && { run }),
      ...(Number.isFinite(outside) && { outside }),
    }
  } catch {
    return null
  }
}

/**
 * Kept apart from the settings, so it goes in no backup. Without room for it, it lasts the visit.
 * @param {Store} store
 * @param {HeldSeeing} held
 * @returns {void}
 */
export function saveSeeing(store, held) {
  try {
    store.setItem(KEY, JSON.stringify(held))
  } catch {
    // An older one left there would come back at the next start with the right age.
  }
}

/**
 * @param {Store} store
 * @returns {void}
 */
export function forgetSeeing(store) {
  try {
    store.removeItem(KEY)
  } catch {
    // A browser that refuses its storage never had one.
  }
}
