/**
 * A link to AstroBin's own search (D-34). The app only links: it never asks AstroBin for anything.
 * AstroBin doesn't document its addresses, so this uses the plain `q` search that other astronomy
 * tools link to, and any change of format is a change here.
 */
const SEARCH = 'https://www.astrobin.com/search/?q='

/**
 * @param {string} name  what the target is called
 * @param {string} [filter]  what the filter is called
 * @returns {string} the address of a search for both
 */
export function astrobinSearch(name, filter) {
  return SEARCH + encodeURIComponent([name, filter].filter(Boolean).join(' '))
}
