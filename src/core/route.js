/**
 * The addresses of the app, such as `#targets/m1?date=2027-01-08&scope=f4`. The part after the `?`
 * says which night is being looked at and through which scope. Never anything about the site (D-40).
 */
import { isDate } from './tonight.js'

/**
 * What is being looked at. A null date means tonight, and a null scope the one chosen for that night.
 * @typedef {{ date: string | null, rigId: string | null }} View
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
  if (date === null && rigId === null) return null
  return {
    date: date !== null && isDate(date) ? date : null,
    rigId: rigId !== null && rigIds.includes(rigId) ? rigId : null,
  }
}

/**
 * @param {{ screen: string, id: string }} place
 * @param {View} view  left out of the address of a screen that isn't about a chosen night
 * @returns {string} such as #targets/m1?date=2027-01-08
 */
export function hashFor({ screen, id }, { date, rigId }) {
  const path = id ? `#${screen}/${id}` : `#${screen}`
  if (!DATED.includes(screen)) return path
  const query = new URLSearchParams()
  if (date) query.set('date', date)
  if (rigId) query.set('scope', rigId)
  return query.size ? `${path}?${query}` : path
}

/**
 * What needs saying about a view: tonight and the night's own scope go without saying.
 * @param {View} view
 * @param {{ tonight: string, ownRigId: string | undefined, rigIds: string[] }} night
 *   `ownRigId` is the scope for the evening the view shows
 * @returns {View}
 */
export function writtenView({ date, rigId }, { tonight, ownRigId, rigIds }) {
  return {
    date: date && date !== tonight ? date : null,
    rigId: rigId && rigId !== ownRigId && rigIds.includes(rigId) ? rigId : null,
  }
}
