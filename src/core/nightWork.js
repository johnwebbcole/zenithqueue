/**
 * Works out the clear targets of several nights, a few at a time, so that a phone stays usable, and
 * remembers each night. Ticking a night again or going back to a scope then takes no work.
 */
import { MAX_NIGHTS } from './nights.js'
import { moonThrough } from './moon.js'
import { nightOf } from './sky.js'
import { clearTargetThrough } from './tonight.js'

/** @typedef {import('./nights.js').NightRows} NightRows */
/** @typedef {Omit<import('./tonight.js').NightOptions, 'night' | 'progress'>} RunOptions */

/** How long to work before letting the page draw and answer taps. */
export const SLICE_MS = 24
/** Enough to go back and forth between a few scopes. */
export const NIGHTS_REMEMBERED = 4 * MAX_NIGHTS

export class NightWork {
  /** By options and date, the one used longest ago first. @type {Map<string, NightRows>} */
  #known = new Map()
  /** The moon of each date at `#site`, which every scope shares. @type {Map<string, ReturnType<typeof moonThrough>>} */
  #moons = new Map()
  #site = ''
  #pause
  #now
  #onnight

  /**
   * @param {{ pause: () => Promise<void>, now?: () => number, onnight?: () => void }} options
   *   `pause` lets the page catch up, and `onnight` hears of each night finished
   */
  constructor({ pause, now = () => performance.now(), onnight = () => {} }) {
    this.#pause = pause
    this.#now = now
    this.#onnight = onnight
  }

  /**
   * @param {RunOptions} options
   * @returns {string} the same for options that give the same nights
   */
  static keyOf({ site, trees, rig, filters }) {
    return JSON.stringify([site, trees, rig, filters])
  }

  /**
   * @param {string} key  from `keyOf`
   * @param {string} date
   * @returns {NightRows | undefined} undefined until it is worked out
   */
  get(key, date) {
    return this.#known.get(`${date} ${key}`)
  }

  /**
   * Work out the nights not known yet, in order. Hours collected are left out of the scores, since
   * they change without the sky changing: `totalNights` adds them.
   * @param {import('./target.js').Target[]} targets
   * @param {RunOptions} options
   * @param {string[]} dates
   * @param {AbortSignal} [signal]  stops it at the next pause. Finished nights are kept.
   * @returns {Promise<void>}
   */
  async run(targets, options, dates, signal) {
    const key = NightWork.keyOf(options)
    const { site } = options
    let since = this.#now()
    for (const date of dates) {
      const id = `${date} ${key}`
      const before = this.#known.get(id)
      if (before) {
        // Used again, so it is the last to be forgotten.
        this.#known.delete(id)
        this.#known.set(id, before)
        continue
      }
      const night = nightOf(date, site)
      /** @type {NightRows} */
      const found = { night, rows: [] }
      if (night) {
        const clear = clearTargetThrough({ ...options, night }, this.#moonOn(date, site))
        for (const target of targets) {
          if (this.#now() - since >= SLICE_MS) {
            await this.#pause()
            if (signal?.aborted) return
            since = this.#now()
          }
          found.rows.push(...clear(target))
        }
      }
      this.#known.set(id, found)
      for (const oldest of this.#known.keys()) {
        if (this.#known.size <= NIGHTS_REMEMBERED) break
        this.#known.delete(oldest)
      }
      this.#onnight()
    }
  }

  #moonOn(/** @type {string} */ date, /** @type {import('./sky.js').Site} */ site) {
    const place = JSON.stringify(site)
    if (place !== this.#site || this.#moons.size > NIGHTS_REMEMBERED) this.#moons.clear()
    this.#site = place
    const moon = this.#moons.get(date) ?? moonThrough({ ...site })
    this.#moons.set(date, moon)
    return moon
  }
}
