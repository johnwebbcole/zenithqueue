/** The person's own Astrospheric key, the forecast it fetches, and when to ask for another. */
import {
  ADDRESS,
  bodyFor,
  forgetAstrospheric,
  forgetKey,
  isAskDue,
  loadAstrospheric,
  loadKey,
  reaches,
  readAstrospheric,
  saveAstrospheric,
  saveKey,
  withAnswer,
} from './core/astrospheric.js'
import { isSamePlace, placeOf } from './core/forecast.js'
import { postForecast } from './platform/forecast.js'

/** @typedef {import('./core/forecast.js').Place} Place */
/** @typedef {import('./core/astrospheric.js').OwnFailure} OwnFailure */

/**
 * The key stays in the store and is read from there for each request. Nothing here holds it, so nothing
 * that shows or copies this can show or copy the key.
 */
export class AstrosphericForecast {
  /** @type {import('./core/astrospheric.js').HeldOwn | null} */
  saved = $state.raw(null)
  asking = $state(false)
  hasKey = $state(false)
  /** What the service said of the last failure, or ''. Not saved. */
  say = $state('')
  #refused = $state(false)

  #store
  #post
  #now
  /** @type {{ place: Place, stop: AbortController } | null} */
  #going = null

  /**
   * @param {{
   *   store: import('./core/forecast.js').Store,
   *   post?: (address: string, body: object, signal: AbortSignal) => Promise<{ status: number, body: unknown }>,
   *   now?: () => number,
   * }} options
   */
  constructor({ store, post = postForecast, now = Date.now }) {
    this.#store = store
    this.#post = post
    this.#now = now
    this.#look()
  }

  /** @returns {OwnFailure | null} why the last try failed, or null */
  get failure() {
    return this.#refused ? 'refused' : (this.saved?.failure ?? null)
  }

  /**
   * Save a key, in place of any other and of what that fetched.
   * @param {string} typed
   * @returns {boolean} whether it was saved
   */
  setKey(typed) {
    const key = typed.trim()
    if (!key || !saveKey(this.#store, { key })) return false
    this.#drop()
    this.#look()
    return true
  }

  /** Delete the key and what it fetched. @returns {void} */
  forget() {
    forgetKey(this.#store)
    this.#drop()
    this.#look()
  }

  /**
   * Delete what is held for anywhere else, and stop asking about it. The key stays.
   * @param {Place | null} place  null when the forecast is off, or there is no key or site
   * @returns {void}
   */
  keepFor(place) {
    if (this.#going && !isSamePlace(this.#going.place, place)) this.#halt()
    if (place && (!this.saved || isSamePlace(this.saved, place))) return
    this.#drop()
  }

  /**
   * Ask, unless it was asked within the hour or couldn't cover the night. The only place requests are made.
   * @param {Place | null} site  null asks for nothing
   * @param {import('./core/sky.js').Night | null} night  the one on a chart
   * @param {boolean} [again]  whether the person asked, or a connection came back
   * @returns {Promise<void>}
   */
  async ask(site, night, again = false) {
    // Another tab may have changed the key, or asked already.
    const saved = this.#look()
    const place = saved && site && placeOf(site)
    this.keepFor(place)
    if (!saved || !place || !night || this.asking || saved.refused) return
    const now = this.#now()
    if (!reaches(night, now) || !isAskDue(this.saved, now, again)) return
    const stop = new AbortController()
    this.#going = { place, stop }
    this.asking = true
    /** @type {ReturnType<typeof readAstrospheric> | { failure: 'connection', say: string }} */
    let read
    try {
      const { status, body } = await this.#post(ADDRESS, bodyFor(place, saved.key), stop.signal)
      read = readAstrospheric(status, body, saved.key)
    } catch {
      read = { failure: 'connection', say: '' }
    }
    if (this.#going?.stop !== stop) return
    this.#halt()
    // Removed or changed in another tab while this was on its way.
    if (loadKey(this.#store)?.key !== saved.key) return
    this.#keep(read, place, saved.key, now)
  }

  #keep(
    /** @type {ReturnType<typeof readAstrospheric> | { failure: 'connection', say: string }} */ read,
    /** @type {Place} */ place,
    /** @type {string} */ key,
    /** @type {number} */ now,
  ) {
    this.say = 'failure' in read ? read.say : ''
    if ('failure' in read && read.failure === 'refused') {
      // Kept with the key, so that a new site or a reload doesn't try the same one again.
      saveKey(this.#store, { key, refused: true })
      this.#refused = true
      return
    }
    const before = this.saved ?? place
    this.saved =
      'failure' in read
        ? { hours: {}, ...before, tried: now, failure: /** @type {Exclude<typeof read.failure, 'refused'>} */ (read.failure) }
        : withAnswer(before, read, now)
    saveAstrospheric(this.#store, this.saved)
  }

  /** Read the store again. @returns {import('./core/astrospheric.js').SavedKey | null} */
  #look() {
    const saved = loadKey(this.#store)
    this.hasKey = !!saved
    this.#refused = !!saved?.refused
    const held = saved && loadAstrospheric(this.#store)
    if (held && held.tried !== this.saved?.tried) this.saved = held
    return saved
  }

  #drop() {
    this.#halt()
    this.saved = null
    this.say = ''
    forgetAstrospheric(this.#store)
  }

  #halt() {
    this.#going?.stop.abort()
    this.#going = null
    this.asking = false
  }
}
