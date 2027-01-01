/**
 * Whether a visit may be reported to a service of the owner's: an unexpected error, or that the page
 * was viewed. This is the one place that decides it. It is on unless the browser asks not to be
 * tracked. To make it opt-in, pass the person's answer in `Visit` and require it here.
 */

/**
 * The parts of the page this reads, so `location` and `navigator` can be passed as they are.
 * @typedef {object} Visit
 * @property {boolean} production  whether this is a production build
 * @property {{ protocol: string, hostname: string }} location
 * @property {{ webdriver?: boolean, doNotTrack?: string | null, globalPrivacyControl?: boolean }} navigator
 */

/**
 * @param {Visit} visit
 * @returns {boolean} false for a development build, a page that isn't on the web, an automated
 *   browser, and a person who turned on Do Not Track or Global Privacy Control
 */
export function visitMayBeReported({ production, location, navigator }) {
  // A native app's page is at a scheme of its own, or at a name ending in .localhost.
  const local = /^(.+\.)?localhost$|^127\.|^\[::1\]$/.test(location.hostname)
  if (!production || location.protocol !== 'https:' || local) return false
  // Firefox once said "yes" where the others say "1".
  const asked = navigator.globalPrivacyControl === true || ['1', 'yes'].includes(navigator.doNotTrack ?? '')
  return !asked && navigator.webdriver !== true
}
