/** Canada's seeing forecast held on this device, and when to ask for more of it. */
import { isSamePlace } from './core/forecast.js'
import { dueHours, forgetSeeing, loadSeeing, noSeeing, readSeeing, restHours, saveSeeing, seeingAddressFor, withHour } from './core/geomet.js'
import { BadAnswer, fetchForecast } from './platform/forecast.js'

/** @typedef {import('./core/forecast.js').Place} Place */
/** @typedef {import('./core/sky.js').Night} Night */

/** How long to leave the service alone after a failure, unless the person asks. */
const RETRY_MS = 5 * 60_000
/** How many hours to ask for at a time. */
const TOGETHER = 3

export class SeeingForecast {
  /** @type {import('./core/geomet.js').HeldSeeing | null} */
  saved = $state.raw(null)
  asking = $state(false)
  /** Why the last try failed, or null. @type {import('./forecast.svelte.js').Failure | null} */
  failure = $state(null)

  #store
  #get
  #now
  /** What is being asked about. @type {{ place: Place, start: number, stop: AbortController } | null} */
  #going = null
  /** When the last try failed, or null. @type {number | null} */
  #failed = null

  /**
   * @param {{
   *   store: import('./core/forecast.js').Store,
   *   get?: (address: string, signal: AbortSignal) => Promise<unknown>,
   *   now?: () => number,
   * }} options
   */
  constructor({
    store,
    // Its usage policy asks for no no-cache headers.
    get = (address, signal) => fetchForecast(address, signal, { cache: 'default' }),
    now = Date.now,
  }) {
    this.#store = store
    this.#get = get
    this.#now = now
    this.saved = loadSeeing(store)
  }

  /**
   * Delete what is held for anywhere else, and stop asking about it.
   * @param {Place | null} place  null when it isn't agreed to, or there is no site
   * @returns {void}
   */
  keepFor(place) {
    if (this.#going && !isSamePlace(this.#going.place, place)) this.#halt()
    if (place && (!this.saved || isSamePlace(this.saved, place))) return
    this.#settle(null)
    this.saved = null
    forgetSeeing(this.#store)
  }

  /**
   * Fetch the hours of a night that aren't held. The only place requests are made.
   * @param {Place | null} place  null asks for nothing
   * @param {Night | null} night  the one shown
   * @param {boolean} [again]  whether to ask even right after a failure
   * @returns {Promise<void>}
   */
  async ask(place, night, again = false) {
    this.keepFor(place)
    if (!place || !night) return
    if (this.#going?.start === +night.start) return
    this.#halt()
    const [first] = dueHours(night, this.saved ?? noSeeing(place), this.#now())
    if (first === undefined) {
      this.failure = null
      return
    }
    if (!again && this.#isResting()) return
    const stop = new AbortController()
    this.#going = { place, start: +night.start, stop }
    this.asking = true
    // By itself, since it says whether the place is covered, and how far.
    await this.#askHour(place, first, stop)
    const rest = this.saved && !stop.signal.aborted ? restHours(night, this.saved, this.#now()) : []
    const next = async () => {
      for (let hour = rest.shift(); hour !== undefined && !stop.signal.aborted; hour = rest.shift()) {
        await this.#askHour(place, hour, stop)
      }
    }
    await Promise.all(Array.from({ length: TOGETHER }, next))
    if (this.#going?.stop !== stop) return
    if (!stop.signal.aborted) this.#settle(null)
    this.#halt()
  }

  /** Stop asking, when something else turns out to give the seeing. What came is kept. @returns {void} */
  pause() {
    if (this.#going) this.#halt()
  }

  /** Ask for one hour and keep it. A failure, or a place not covered, stops the others at once. */
  async #askHour(/** @type {Place} */ place, /** @type {number} */ hour, /** @type {AbortController} */ stop) {
    /** @type {ReturnType<typeof readSeeing>} */
    let read
    try {
      read = readSeeing(await this.#get(seeingAddressFor(place, hour), stop.signal), hour)
      if (!read) throw new BadAnswer('Not a seeing forecast')
    } catch (error) {
      if (stop.signal.aborted) return
      this.#settle(error instanceof BadAnswer ? 'answer' : 'connection')
      stop.abort()
      return
    }
    if (stop.signal.aborted) return
    const held = this.saved ?? noSeeing(place)
    // Kept as each comes, so that a night half finished isn't asked for again from the start.
    this.saved = read === 'outside' ? { ...held, outside: this.#now() } : withHour(held, hour, read, this.#now())
    saveSeeing(this.#store, this.saved)
    if (read !== 'outside') return
    this.#settle(null)
    stop.abort()
  }

  #settle(/** @type {import('./forecast.svelte.js').Failure | null} */ failure) {
    this.failure = failure
    this.#failed = failure && this.#now()
  }

  #halt() {
    this.#going?.stop.abort()
    this.#going = null
    this.asking = false
  }

  #isResting() {
    if (this.#failed === null) return false
    const age = this.#now() - this.#failed
    // A time still to come means the device's clock was wrong.
    return age >= 0 && age < RETRY_MS
  }
}
