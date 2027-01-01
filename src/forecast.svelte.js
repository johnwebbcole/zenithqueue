/** The cloud, haze and temperature forecast held on this device, and when to ask for another. */
import {
  addressFor,
  forgetForecast,
  hazeAddressFor,
  isSamePlace,
  loadForecast,
  readForecast,
  saveForecast,
  withHaze,
} from './core/forecast.js'
import { BadAnswer, fetchForecast } from './platform/forecast.js'

/** @typedef {import('./core/forecast.js').Place} Place */
/** @typedef {'connection' | 'answer'} Failure  not reached in time, or an answer that can't be used */

/**
 * What a screen shows of Canada's seeing forecast. `agreed` is missing until the person has been asked,
 * and `held` is whether any of it is on this device.
 * @typedef {{ agreed?: boolean, held: boolean, asking: boolean, failure: Failure | null }} ShownSeeing
 */

/**
 * What a screen shows of the person's own Astrospheric key: whether there is one, never the key itself.
 * `failure` is why its last try failed, `say` the service's own words on it, and `used` whether anything
 * from it is held.
 * @typedef {{
 *   saved: boolean,
 *   failure: import('./core/astrospheric.js').OwnFailure | null,
 *   say: string,
 *   asking: boolean,
 *   used: boolean,
 * }} ShownOwn
 */

/**
 * What a screen shows of the forecast. `fetched` is null with none to show, and `reachable` is false
 * when the nights are past or too far off.
 * @typedef {{
 *   on: boolean,
 *   fetched: number | null,
 *   reachable: boolean,
 *   asking: boolean,
 *   failure: Failure | null,
 *   seeing: ShownSeeing,
 *   own: ShownOwn,
 *   now: number,
 *   tz: string,
 * }} Shown
 */

/** How long an answer is good for. */
const FRESH_MS = 60 * 60_000
/** How long to leave the service alone after a failure, unless the person asks. */
const RETRY_MS = 5 * 60_000

export class CloudForecast {
  /** @type {import('./core/forecast.js').Forecast | null} */
  saved = $state.raw(null)
  asking = $state(false)
  /** Why the last try failed, or null. @type {Failure | null} */
  failure = $state(null)

  #store
  #get
  #now
  /** The last place asked about. @type {Place | null} */
  #place = null
  #tried = 0
  /** @type {AbortController | null} */
  #stop = null

  /**
   * @param {{
   *   store: import('./core/forecast.js').Store,
   *   get?: (address: string, signal: AbortSignal) => Promise<unknown>,
   *   now?: () => number,
   * }} options
   */
  constructor({ store, get = fetchForecast, now = Date.now }) {
    this.#store = store
    this.#get = get
    this.#now = now
    this.saved = loadForecast(store)
  }

  /**
   * Delete what is held for anywhere else, and stop asking about it.
   * @param {Place | null} place  null when the forecast is turned off, or there is no site
   * @returns {void}
   */
  keepFor(place) {
    if (this.#place && !isSamePlace(this.#place, place)) {
      this.#stop?.abort()
      this.#stop = null
      this.#place = null
      this.asking = false
      this.failure = null
    }
    if (place && (!this.saved || isSamePlace(this.saved, place))) return
    this.saved = null
    forgetForecast(this.#store)
  }

  /**
   * Fetch the forecast, unless the one held is fresh. The only place requests are made.
   * @param {Place | null} place  null asks for nothing
   * @param {boolean} [again]  whether to ask even right after a failure
   * @param {{ haze?: boolean }} [needs]  whether haze is needed, which it isn't when Astrospheric gives
   *   the transparency. None is then held, so that it is asked for as soon as it is needed.
   * @returns {Promise<void>}
   */
  async ask(place, again = false, { haze: needsHaze = true } = {}) {
    this.keepFor(place)
    if (!place || this.asking || !this.#isDue(again, needsHaze)) return
    const stop = new AbortController()
    this.#stop = stop
    this.#place = place
    this.#tried = this.#now()
    this.asking = true
    const before = this.saved
    // It fails on its own: the rest is good without it.
    const haze = needsHaze ? this.#get(hazeAddressFor(place), stop.signal).catch(() => null) : null
    try {
      const answer = await this.#get(addressFor(place), stop.signal)
      if (stop.signal.aborted) return
      const forecast = readForecast(answer, place, this.#now(), before)
      if (!forecast) throw new BadAnswer('Not a forecast')
      this.failure = null
      if (!haze) {
        this.saved = forecast
        saveForecast(this.#store, forecast)
        return
      }
      // Shown while the haze is on its way, with what is known of it. Saved without any, so that an app
      // closed before it comes asks again when opened.
      this.saved = withHaze(forecast, null, before)
      saveForecast(this.#store, forecast)
      const hazeAnswer = await haze
      if (stop.signal.aborted) return
      this.saved = withHaze(forecast, hazeAnswer, before)
      saveForecast(this.#store, this.saved)
    } catch (error) {
      if (stop.signal.aborted) return
      this.failure = error instanceof BadAnswer ? 'answer' : 'connection'
    } finally {
      if (this.#stop === stop) {
        // Haze is no use without the cloud.
        stop.abort()
        this.#stop = null
        this.asking = false
      }
    }
  }

  #isDue(/** @type {boolean} */ again, /** @type {boolean} */ needsHaze) {
    const since = (/** @type {number} */ time, /** @type {number} */ wait) => {
      const age = this.#now() - time
      // A time still to come means the device's clock was wrong.
      return age < 0 || age >= wait
    }
    // One from before temperatures or haze were asked for is due, however new.
    if (this.saved?.temperature && (this.saved.haze || !needsHaze) && !since(this.saved.fetched, FRESH_MS)) return false
    return again || !this.failure || since(this.#tried, RETRY_MS)
  }
}
