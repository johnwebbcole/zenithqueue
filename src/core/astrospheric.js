/**
 * Astrospheric's cloud, transparency and seeing, for a member who has entered their own key for it
 * (D-49): what is sent, what the answers say, when to ask, and what is kept.
 */
import { cellHours, hoursOf, placeOf } from './forecast.js'
import { isOver } from './geomet.js'
import { isSeeingValue } from './seeing.js'

/** @typedef {import('./forecast.js').Place} Place */
/** @typedef {import('./forecast.js').SkyRow} SkyRow */
/** @typedef {import('./forecast.js').Store} Store */
/** @typedef {import('./sky.js').Night} Night */
/** @typedef {[cloud: number | null, transparency: number | null, seeing: number | null]} Values
 *   One hour's, each a whole number: percent, Astrospheric's own scale, and 0 to 5. */
/**
 * Why it has nothing: not reached in time, no usable answer, a key it doesn't accept, no credits left,
 * too many requests, or a place it doesn't cover.
 * @typedef {'connection' | 'answer' | 'refused' | 'credits' | 'busy' | 'outside'} OwnFailure
 */
/**
 * What is held for one place. Times are in milliseconds since 1970.
 * @typedef {Place & {
 *   hours: Record<number, Values>,
 *   tried: number,
 *   fetched?: number,
 *   credits?: number,
 *   failure?: Exclude<OwnFailure, 'refused'>,
 * }} HeldOwn
 *   `hours` is by the whole hour. `tried` is when it was last asked, and `failure` how that went if badly.
 *   `fetched` is when the last answer came, and `credits` how many it said are left this month.
 */
/** @typedef {{ key: string, refused?: true }} SavedKey  `refused` once Astrospheric hasn't accepted it */
/** @typedef {{ hours: Record<number, Values>, credits?: number }} Answer */

export const ADDRESS = 'https://v2-api-public.astrospheric.com/api/GetForecastData'
const VARIABLES = /** @type {const} */ (['Cloud', 'Transparency', 'Seeing'])
// Apart from the settings, which go in the backup and which an agent's tools can read some of.
const KEY_KEY = 'zenithqueue.astrospheric-key'
const HELD_KEY = 'zenithqueue.astrospheric'
const HOUR_MS = 60 * 60_000
/** How long to leave it alone after asking, however that went. A call costs some of the month's credits. */
const WAIT_MS = HOUR_MS
/** A place it doesn't cover stays that way. */
const OUTSIDE_MS = 24 * HOUR_MS
/** How far ahead an answer goes. One on 2026-12-31 had 82 hours. */
const REACH_MS = 82 * HOUR_MS
/** How long to keep an hour once it is past, so that a night keeps its start. */
const KEPT_MS = 24 * HOUR_MS
const LONGEST_SAY = 200
/**
 * The most that each band of its transparency goes up to, best first. Anything more is cloudy. Its v2
 * page leaves these out: they are from its older v1 page, for the owner to confirm.
 * @type {{ most: number, words: string, band: import('./forecast.js').Band }[]}
 */
const TRANSPARENCY = [
  { most: 5, words: 'excellent', band: 'good' },
  { most: 9, words: 'above average', band: 'good' },
  { most: 13, words: 'average', band: 'fair' },
  { most: 23, words: 'below average', band: 'poor' },
  { most: 27, words: 'poor', band: 'poor' },
]

/**
 * @param {Place} site  rounded here too, so that no caller can send an exact position
 * @param {string} key  it goes here and nowhere else, never in an address
 * @returns {{ APIKey: string, Latitude: number, Longitude: number, Variables: string[] }} all that is sent
 */
export function bodyFor(site, key) {
  const { lat, lon } = placeOf(site)
  return { APIKey: key, Latitude: lat, Longitude: lon, Variables: [...VARIABLES] }
}

/**
 * @param {unknown} text  an answer's hour in universal time. Its page and a real answer wrote other times
 *   in two ways, so each way that can't be mistaken is read.
 * @returns {number | null} in milliseconds, or null when it isn't a whole hour
 */
function hourOf(text) {
  const parts = /^(\d{4})[-_]?(\d\d)[-_]?(\d\d)[T _]?(\d\d)(?::00(?::00(?:\.0+)?)?)?(?:Z|\+00:00)?$/.exec(String(text))
  if (!parts) return null
  const [, year, month, day, hour] = parts
  const time = Date.parse(`${year}-${month}-${day}T${hour}:00:00Z`)
  return Number.isFinite(time) ? time : null
}

const isCloud = (/** @type {number} */ value) => value >= 0 && value <= 100
const isTransparency = (/** @type {number} */ value) => Number.isFinite(value) && value >= 0
/** In the order of `VARIABLES`. */
const CHECKS = [isCloud, isTransparency, isSeeingValue]

/** @returns {value is Values} */
const areValues = (/** @type {unknown} */ value) =>
  Array.isArray(value) && value.length === CHECKS.length && CHECKS.every((check, i) => value[i] === null || (Number.isInteger(value[i]) && check(value[i])))

/** @returns {Values | null} one hour's values, or null when any isn't on its scale */
function valuesOf(/** @type {any} */ entry) {
  const values = VARIABLES.map((name) => {
    if (entry[name] === null) return null
    const value = entry[name]?.ActualValue
    return typeof value === 'number' ? Math.round(value) : value
  })
  return areValues(values) ? values : null
}

/** @returns {Answer | null} */
function answerOf(/** @type {any} */ body) {
  const entries = body?.HourlyForecast
  if (!Array.isArray(entries) || !entries.length) return null
  /** @type {Record<number, Values>} */
  const hours = {}
  for (const entry of entries) {
    const hour = hourOf(entry?.UTCForecastHour)
    const values = hour === null ? null : valuesOf(entry)
    if (hour === null || !values) return null
    hours[hour] = values
  }
  const credits = body.APICreditsRemaining
  return { hours, ...(Number.isFinite(credits) && credits >= 0 && { credits }) }
}

/** @returns {string} what an error answer says, as one short line. Nothing if it repeats the key. */
function sayOf(/** @type {any} */ body, /** @type {string} */ key) {
  const said = typeof body?.ErrorInfo === 'string' ? body.ErrorInfo.replace(/\s+/g, ' ').trim() : ''
  if (said.toLowerCase().includes(key.toLowerCase())) return ''
  return said.length > LONGEST_SAY ? `${said.slice(0, LONGEST_SAY)}…` : said
}

const saysNoData = (/** @type {unknown} */ body) => {
  const text = JSON.stringify(body) ?? ''
  return text.length < 2 * LONGEST_SAY && /no data/i.test(text)
}

/**
 * @param {number} status
 * @param {unknown} body  what came, as JSON if it was that, else as text
 * @param {string} key  the one it was asked with, to keep it out of what is shown
 * @returns {Answer | { failure: Exclude<OwnFailure, 'connection'>, say: string }} `say` is its own
 *   reason, as plain text, or ''
 */
export function readAstrospheric(status, body, key) {
  const fail = (/** @type {Exclude<OwnFailure, 'connection'>} */ failure) => ({ failure, say: sayOf(body, key) })
  // Only the API gives a reason. Without one, something on the way refused, and the key may be good.
  if (status === 403 && typeof (/** @type {any} */ (body)?.ErrorInfo) === 'string') {
    // It answers 403 for a bad key and for no credits, and only the words tell them apart.
    return fail(/credit|quota|\bcap\b|exceed/i.test(/** @type {any} */ (body).ErrorInfo) ? 'credits' : 'refused')
  }
  if (status === 429) return fail('busy')
  if (saysNoData(body)) return fail('outside')
  return (status === 200 && answerOf(body)) || fail('answer')
}

/**
 * @param {Night} night
 * @param {number} now
 * @returns {boolean} whether an answer now could cover what is left of it
 */
export function reaches(night, now) {
  const last = hoursOf(night).at(-1)
  return last !== undefined && !isOver(last, now) && last <= now + REACH_MS
}

/**
 * @param {HeldOwn | null} held
 * @param {number} now
 * @param {boolean} [again]  whether the person asked. That helps only when nothing usable came.
 * @returns {boolean}
 */
export function isAskDue(held, now, again = false) {
  if (!held || (again && (held.failure === 'connection' || held.failure === 'answer'))) return true
  const age = now - held.tried
  // A time still to come means the device's clock was wrong.
  return age < 0 || age >= (held.failure === 'outside' ? OUTSIDE_MS : WAIT_MS)
}

/**
 * @param {HeldOwn | Place} before  what it replaces, for the same place
 * @param {Answer} answer
 * @param {number} now
 * @returns {HeldOwn} with the hours that came, and those before them that aren't long past. An answer
 *   starts at the present hour, so a night already begun would lose its start.
 */
export function withAnswer(before, { hours, credits }, now) {
  const earlier = 'hours' in before ? before.hours : {}
  const kept = Object.entries({ ...earlier, ...hours }).filter(([hour]) => Number(hour) >= now - KEPT_MS)
  const { lat, lon } = before
  return { lat, lon, hours: Object.fromEntries(kept), tried: now, fetched: now, ...(credits !== undefined && { credits }) }
}

/**
 * Its transparency through a night. Unlike the one worked out from haze it isn't a percent, and lower
 * is better.
 * @param {Night} night
 * @param {(time: number) => number | null} valueAt  for a whole hour, or null with none
 * @returns {SkyRow}
 */
export function transparencyRow(night, valueAt) {
  const cells = cellHours(night).map(({ at, from, to }) => {
    const value = valueAt(at)
    const step = value === null ? -1 : TRANSPARENCY.findIndex(({ most }) => value <= most)
    return { from, to, value, step }
  })
  const known = cells.filter(({ value }) => value !== null)
  const clear = known.filter(({ step }) => step >= 0)
  const range = (/** @type {unknown} */ from, /** @type {unknown} */ to) => (from === to ? `${from}` : `${from} to ${to}`)
  const ends = (/** @type {number[]} */ numbers) => /** @type {const} */ ([Math.min(...numbers), Math.max(...numbers)])
  const [best, worst] = ends(clear.map(({ step }) => step))
  const words = clear.length
    ? `${range(TRANSPARENCY[best]?.words, TRANSPARENCY[worst]?.words)}, ${range(...ends(clear.map(({ value }) => Number(value))))}` +
      (clear.length < known.length ? ', cloudy for part of the night' : '')
    : 'cloudy, so there is no transparency to give'
  return {
    label: 'Transparency',
    cells: cells.map(({ from, to, value, step }) => ({
      from,
      to,
      text: step < 0 ? '' : `${value}`,
      band: value === null ? null : (TRANSPARENCY[step]?.band ?? 'cloudy'),
    })),
    summary: words + (known.length < cells.length ? ', no forecast for part of the night' : ''),
  }
}

/**
 * @param {Store} store
 * @returns {SavedKey | null}
 */
export function loadKey(store) {
  try {
    const { key, refused } = JSON.parse(store.getItem(KEY_KEY) ?? 'null') ?? {}
    return typeof key === 'string' && key ? { key, ...(refused === true && { refused }) } : null
  } catch {
    return null
  }
}

/**
 * @param {Store} store
 * @param {SavedKey} saved
 * @returns {boolean} whether the browser kept it
 */
export function saveKey(store, saved) {
  try {
    store.setItem(KEY_KEY, JSON.stringify(saved))
    return true
  } catch {
    return false
  }
}

/**
 * @param {Store} store
 * @returns {void}
 */
export function forgetKey(store) {
  forget(store, KEY_KEY)
}

/** @type {readonly unknown[]} */
const FAILURES = ['connection', 'answer', 'credits', 'busy', 'outside']

/**
 * @param {Store} store
 * @returns {HeldOwn | null} null when nothing usable is saved. Damaged hours are left out.
 */
export function loadAstrospheric(store) {
  try {
    const { lat, lon, hours, tried, fetched, credits, failure } = JSON.parse(store.getItem(HELD_KEY) ?? 'null') ?? {}
    if (![lat, lon, tried].every(Number.isFinite) || typeof hours !== 'object' || hours === null) return null
    const usable = Object.entries(hours).filter(([hour, values]) => Number.isFinite(Number(hour)) && areValues(values))
    return {
      ...{ lat, lon, tried, hours: Object.fromEntries(usable) },
      ...(Number.isFinite(fetched) && { fetched }),
      ...(Number.isFinite(credits) && { credits }),
      ...(FAILURES.includes(failure) && { failure }),
    }
  } catch {
    return null
  }
}

/**
 * It never holds the key. Without room for it, it lasts the visit.
 * @param {Store} store
 * @param {HeldOwn} held
 * @returns {void}
 */
export function saveAstrospheric(store, held) {
  try {
    store.setItem(HELD_KEY, JSON.stringify(held))
  } catch {
    // An older one left there would come back at the next start with the right age.
  }
}

/**
 * @param {Store} store
 * @returns {void}
 */
export function forgetAstrospheric(store) {
  forget(store, HELD_KEY)
}

function forget(/** @type {Store} */ store, /** @type {string} */ key) {
  try {
    store.removeItem(key)
  } catch {
    // A browser that refuses its storage never had one.
  }
}
