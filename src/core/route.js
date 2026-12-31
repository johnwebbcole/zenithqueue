/**
 * The addresses of the app, such as `#targets/m1?date=2027-01-08&scope=f4`. The part after the `?`
 * says which night is being looked at and through which scope. Never anything about the site (D-49).
 *
 * A run of nights adds its last one, and those set by hand, such as
 * `#targets?date=2027-01-05&through=2027-01-09&off=2027-01-07`. Several are joined by a dot, and `on`
 * lists any ticked by hand. A night in neither is at its default.
 */
import { eveningsOf } from './nights.js'
import { isDate } from './tonight.js'

/**
 * What is being looked at. A null date means tonight, and a null scope the one chosen for that night.
 * `nights` is there only for a run of several.
 * @typedef {{ date: string | null, rigId: string | null, nights?: import('./nights.js').NightRun }} View
 */

/** The screens about a chosen night. Next up is always about now. */
const DATED = ['tonight', 'targets']

/**
 * @param {string} hash  with or without its #
 * @returns {{ screen: string, id: string, query: URLSearchParams }} id is '' when the address names
 *   only a screen
 */
export function parseHash(hash) {
  const [path = '', ...query] = hash.replace(/^#/, '').split('?')
  const [screen = '', ...rest] = path.split('/')
  return { screen, id: rest.join('/'), query: new URLSearchParams(query.join('?')) }
}

/**
 * @param {URLSearchParams} query
 * @param {string[]} rigIds  the scopes there are
 * @returns {View | null} null when the address says nothing about the night. An impossible date or
 *   an unknown scope counts as not given.
 */
export function readView(query, rigIds) {
  const date = query.get('date')
  const rigId = query.get('scope')
  const last = query.get('through')
  if (date === null && rigId === null && last === null) return null
  const run = last !== null && isDate(last) && { last, ticks: { ...ticksIn(query, 'on'), ...ticksIn(query, 'off') } }
  return {
    date: date !== null && isDate(date) ? date : null,
    rigId: rigId !== null && rigIds.includes(rigId) ? rigId : null,
    ...(run && { nights: run }),
  }
}

/** @returns {import('./nights.js').Ticks} */
function ticksIn(/** @type {URLSearchParams} */ query, /** @type {'on' | 'off'} */ name) {
  const dates = (query.get(name) ?? '').split('.').filter(isDate)
  return Object.fromEntries(dates.map((date) => [date, name === 'on']))
}

/**
 * @param {{ screen: string, id: string }} place
 * @param {View} view  left out of the address of a screen that isn't about a chosen night
 * @returns {string} such as #targets/m1?date=2027-01-08
 */
export function hashFor({ screen, id }, { date, rigId, nights }) {
  const path = id ? `#${screen}/${id}` : `#${screen}`
  if (!DATED.includes(screen)) return path
  const query = new URLSearchParams()
  if (date) query.set('date', date)
  if (rigId) query.set('scope', rigId)
  if (nights) {
    query.set('through', nights.last)
    for (const name of ['on', 'off']) {
      const dates = Object.keys(nights.ticks).filter((night) => nights.ticks[night] === (name === 'on'))
      if (dates.length) query.set(name, dates.sort().join('.'))
    }
  }
  return query.size ? `${path}?${query}` : path
}

/**
 * What needs saying about a view: tonight, the night's own scope, a run that is over and ticks outside
 * it go without saying.
 * @param {View} view
 * @param {{ tonight: string, ownRigId: string | undefined, rigIds: string[] }} night
 *   `ownRigId` is the scope for the evening the view shows
 * @returns {View}
 */
export function writtenView({ date, rigId, nights }, { tonight, ownRigId, rigIds }) {
  const evenings = eveningsOf(date ?? tonight, nights)
  const last = evenings.length > 1 && evenings.at(-1)?.date
  const inRun = new Set(evenings.map((evening) => evening.date))
  return {
    date: date && date !== tonight ? date : null,
    rigId: rigId && rigId !== ownRigId && rigIds.includes(rigId) ? rigId : null,
    ...(nights &&
      last && { nights: { last, ticks: Object.fromEntries(Object.entries(nights.ticks).filter(([on]) => inRun.has(on))) } }),
  }
}
