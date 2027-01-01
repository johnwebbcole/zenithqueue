/**
 * Count a visit to the published app in the owner's Google Analytics: one request, once the page
 * has loaded. What it says is decided in core/pageView.js, and whether this visit sends it in
 * core/visitGates.js. Nothing is read from cookies or storage, or written to them.
 */
import { pageViewAddress } from './core/pageView.js'
import { visitMayBeReported } from './core/visitGates.js'

/**
 * The parts of `window` this uses.
 * @typedef {object} Page
 * @property {{ protocol: string, hostname: string, origin: string, pathname: string }} location
 * @property {import('./core/visitGates.js').Visit['navigator'] & { language?: string }} navigator
 * @property {{ width: number, height: number }} [screen]
 * @property {{ readyState: string, referrer: string }} document
 * @property {EventTarget['addEventListener']} addEventListener
 */

/**
 * @typedef {object} Counted
 * @property {string | undefined} measurementId  without one, nothing happens
 * @property {boolean} production
 * @property {Page} page  `window`
 * @property {(address: string, init: RequestInit) => Promise<unknown>} [send]  `fetch`
 */

/**
 * @param {Counted} visit
 * @returns {void}
 */
export function countVisit({ measurementId, production, page, send = (address, init) => fetch(address, init) }) {
  const { location, navigator, document, screen } = page
  if (!measurementId || !visitMayBeReported({ production, location, navigator })) return
  // Made at the start, so that nothing the app does to the address afterwards gets in.
  const address = pageViewAddress({
    measurementId,
    page: location,
    referrer: document.referrer,
    language: navigator.language,
    screen,
    random: Math.random(),
    now: Date.now(),
  })
  if (!address) return

  const request = async () => {
    try {
      // Nothing is read back, no cookie goes with it, and closing the tab doesn't cancel it.
      await send(address, { method: 'POST', mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true })
    } catch {
      // Blocked or offline. The visit isn't counted, and that is all.
    }
  }
  if (document.readyState === 'complete') request()
  else page.addEventListener('load', request, { once: true })
}
