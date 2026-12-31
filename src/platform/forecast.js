/** Ask the weather service, sending nothing beyond the address and what any browser sends. */

/** The service was reached, but its answer can't be used. */
export class BadAnswer extends Error {}

const LIMIT_MS = 15_000

/**
 * @param {string} address
 * @param {AbortSignal} signal  stops it
 * @param {{
 *   get?: (address: string, options: RequestInit) => Promise<Response>,
 *   limitMs?: number,
 *   cache?: RequestCache,
 * }} [options]  `cache` is 'default' for a service that asks not to be sent the no-cache headers that
 *   go with 'no-store'. The browser may then keep a copy of the answer for as long as the service says.
 * @returns {Promise<unknown>} the JSON it sent
 * @throws {BadAnswer} for an error answer or one that isn't JSON. Any other error means there was no
 *   answer in time.
 */
export async function fetchForecast(address, signal, { get = fetch, limitMs = LIMIT_MS, cache = 'no-store' } = {}) {
  signal.throwIfAborted()
  const stop = new AbortController()
  const pass = () => stop.abort(signal.reason)
  signal.addEventListener('abort', pass)
  // The limit covers the whole answer, not only its start.
  const timer = setTimeout(() => stop.abort(new Error('Out of time')), limitMs)
  try {
    const response = await get(address, {
      signal: stop.signal,
      referrerPolicy: 'no-referrer',
      credentials: 'omit',
      // The app keeps the answer itself, and deletes it when asked to.
      cache,
      // The position goes to the service named to the person, and nowhere else.
      redirect: 'error',
    })
    if (!response.ok) throw new BadAnswer(`Status ${response.status}`)
    const text = await response.text()
    try {
      return JSON.parse(text)
    } catch {
      throw new BadAnswer('Not JSON')
    }
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', pass)
  }
}
