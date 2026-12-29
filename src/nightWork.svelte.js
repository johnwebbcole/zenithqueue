/** The one NightWork of the app, so that nights worked out on Targets are still there after a look at a target. */
import { NightWork } from './core/nightWork.js'

let finished = $state(0)

const work = new NightWork({
  pause: () => new Promise((resolve) => setTimeout(resolve)),
  onnight: () => finished++,
})

/**
 * @param {string} key  from `NightWork.keyOf`
 * @param {string} date
 * @returns {import('./core/nights.js').NightRows | undefined} undefined until it is worked out, and then followed by the screen
 */
export function nightRows(key, date) {
  void finished
  return work.get(key, date)
}

/** @type {typeof work.run} */
export const workOut = (...asked) => work.run(...asked)
