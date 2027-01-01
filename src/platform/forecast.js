/** Ask the weather service, sending nothing beyond the address and what any browser sends. */

/** The service was reached, but its answer can't be used. */
export class BadAnswer extends Error {}

const LIMIT_MS = 15_000

/** What every request has: no referrer, no cookies, no other address, and no copy kept unless asked for. */
const PRIVATELY = /** @type {const} */ ({
  referrerPolicy: 'no-referrer',
  credentials: 'omit',
  // The app keeps the answer itself, and deletes it when asked to.
  cache: 'no-store',
  // What is sent goes to the service named to the person, and nowhere else.
  redirect: 'error',
})

/**
 * @typedef {{ get?: (address: string, options: RequestInit) => Promise<Response>, limitMs?: number }} Limits
 *   `get` stands in for the browser's `fetch`.
 */

/**
 * @param {string} address
 * @param {RequestInit} options
 * @param {AbortSignal} signal
 * @param {Limits} limits
 * @returns {Promise<{ status: number, ok: boolean, text: string }>} the whole answer, in time
 */
async function exchange(address, options, signal, { get = fetch, limitMs = LIMIT_MS }) {
  signal.throwIfAborted()
  const stop = new AbortController()
  const pass = () => stop.abort(signal.reason)
  signal.addEventListener('abort', pass)
  // The limit covers the whole answer, not only its start.
  const timer = setTimeout(() => stop.abort(new Error('Out of time')), limitMs)
  try {
    const response = await get(address, { ...PRIVATELY, ...options, signal: stop.signal })
    return { status: response.status, ok: response.ok, text: await response.text() }
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', pass)
  }
}

/**
 * @param {string} address
 * @param {AbortSignal} signal  stops it
 * @param {Limits & { cache?: RequestCache }} [options]  `cache` is 'default' for a service that asks not
 *   to be sent the no-cache headers that go with 'no-store'. The browser may then keep a copy of the
 *   answer for as long as the service says.
 * @returns {Promise<unknown>} the JSON it sent
 * @throws {BadAnswer} for an error answer or one that isn't JSON. Any other error means there was no
 *   answer in time.
 */
export async function fetchForecast(address, signal, { cache = 'no-store', ...limits } = {}) {
  const { ok, status, text } = await exchange(address, { cache }, signal, limits)
  if (!ok) throw new BadAnswer(`Status ${status}`)
  try {
    return JSON.parse(text)
  } catch {
    throw new BadAnswer('Not JSON')
  }
}

/**
 * Ask with a body, for a service whose key must not go in an address.
 * @param {string} address
 * @param {object} body  sent as JSON
 * @param {AbortSignal} signal  stops it
 * @param {Limits} [limits]
 * @returns {Promise<{ status: number, body: unknown }>} whatever it answered, an error too, since its
 *   words say why. `body` is text when it isn't JSON.
 * @throws {unknown} when there was no answer in time. The error never holds what was sent.
 */
export async function postForecast(address, body, signal, limits = {}) {
  const options = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
  const { status, text } = await exchange(address, options, signal, limits)
  try {
    return { status, body: JSON.parse(text) }
  } catch {
    return { status, body: text }
  }
}
