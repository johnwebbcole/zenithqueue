/**
 * The one page view the published app sends to the owner's Google Analytics, as an address. The
 * app sends it itself, so no script of Google's runs in the page, where it could read what is
 * saved. Of the page only the origin and path go, and of a referring page only its origin: the part
 * after `#` can hold a date, a scope and a target.
 */

/**
 * Where Google's own script sends a page view. Google doesn't document it, so if it changes, visits
 * stop being counted and nothing else breaks.
 */
export const COLLECT_ADDRESS = 'https://www.google-analytics.com/g/collect'

/**
 * @param {string} id
 * @returns {boolean} whether it is a Google Analytics 4 measurement ID, such as G-XXXXXXXX
 */
export function isMeasurementId(id) {
  return /^G-[A-Z0-9]{4,20}$/.test(id)
}

/**
 * @param {string} referrer  the address of the page that linked here
 * @param {string} own  the app's origin
 * @returns {string | null} the other website's origin, or null for none, the app's own and anything
 *   that isn't a web address
 */
function otherSite(referrer, own) {
  if (!/^https?:\/\//.test(referrer) || !URL.canParse(referrer)) return null
  const { origin } = new URL(referrer)
  return origin === own ? null : `${origin}/`
}

/**
 * @typedef {object} PageView
 * @property {string} measurementId
 * @property {{ origin: string, pathname: string }} page  `location`, of which nothing else is read
 * @property {string} referrer  `document.referrer`
 * @property {string | undefined} language  the browser's
 * @property {{ width: number, height: number } | undefined} screen
 * @property {number} random  from 0 up to 1, new each time, so that two visits can't be joined
 * @property {number} now  ms since 1970
 */

/**
 * @param {PageView} view
 * @returns {string | null} the address to POST to, or null without a usable measurement ID
 */
export function pageViewAddress({ measurementId, page, referrer, language, screen, random, now }) {
  if (!isMeasurementId(measurementId)) return null
  const seconds = String(Math.floor(now / 1000))
  const fields = new URLSearchParams({
    v: '2',
    tid: measurementId,
    // The visitor and the session. Neither is kept, so every load is a new one.
    cid: `${Math.floor(random * 2 ** 31)}.${seconds}`,
    sid: seconds,
    sct: '1',
    _ss: '1', // starts a session, so that the view counts as a visit
    // A first visit, in a new session. Without these, Google records the view but counts no active user.
    _fv: '1',
    _nsi: '1',
    npa: '1', // not for personalizing ads (D-5)
    en: 'page_view',
    dl: `${page.origin}${page.pathname}`,
  })
  const site = otherSite(referrer, page.origin)
  if (site) fields.set('dr', site)
  if (language) fields.set('ul', language.toLowerCase())
  if (screen) fields.set('sr', `${screen.width}x${screen.height}`)
  return `${COLLECT_ADDRESS}?${fields}`
}
