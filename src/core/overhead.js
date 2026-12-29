/**
 * How long things really take on this gear, from when each frame of past nights began (D-31).
 * Until enough nights are known, the guesses stay.
 */
import { OVERHEAD } from './frames.js'
import { SWITCH_MINUTES } from './planner.js'

/** @typedef {import('./progress.js').NightFrames} NightFrames */
/** @typedef {'setupMin' | 'gapSec' | 'refocusMin'} Timing  what is measured, with its unit */
/**
 * @typedef {object} Measured
 * @property {number | null} value  the middle one of all found, or null when there are none to trust
 * @property {number} nights  how many nights it comes from
 * @property {'few' | 'unclear' | null} why  why the guess has to stay, or null when it needn't.
 *   `few`: from too few nights. `unclear`: nothing stands out as this.
 */
/** @typedef {Record<Timing, Measured>} MeasuredOverhead */
/**
 * What the frame counts allow for.
 * @typedef {object} Allowances
 * @property {number} setupMin  minutes to slew, center and focus
 * @property {number | null} gapSec  seconds between two frames, or null for the guess, a share of the exposure
 * @property {number | null} refocusMin  minutes for each refocus, or null for the scope's own guess
 */

/** What to allow for until there are measured times. @type {Allowances} */
export const GUESSES = { setupMin: SWITCH_MINUTES, gapSec: null, refocusMin: null }
/** Nights needed before a measured time replaces a guess. */
export const NIGHTS_NEEDED = 3
/** A longer gap is clouds or a break. */
export const GAP_LIMIT_MINUTES = 30
/** A refocus takes at least this long, and this many times the usual gap. */
const PAUSE_SEC = 60
const PAUSE_TIMES = 3
/** Pauses after more than this share of the frames aren't refocuses, but slow dithering. */
const PAUSE_SHARE = 0.15
/** Refocuses take about as long each time: this share of them within half of the middle one. */
const ALIKE_SHARE = 2 / 3

/** @returns {number} the middle value, or NaN of none */
function median(/** @type {number[]} */ values) {
  const sorted = values.toSorted((a, b) => a - b)
  const middle = sorted.length / 2
  return ((sorted[Math.ceil(middle) - 1] ?? NaN) + (sorted[Math.floor(middle)] ?? NaN)) / 2
}

const mean = (/** @type {number[]} */ values) => values.reduce((sum, value) => sum + value, 0) / values.length

/** @returns {Measured} */
function measured(/** @type {number[]} */ values, /** @type {number} */ nights) {
  if (!values.length) return { value: null, nights: 0, why: 'few' }
  return { value: median(values), nights, why: nights < NIGHTS_NEEDED ? 'few' : null }
}

/** The gaps of one night, in seconds: those before a new target, and a list for each turn on one. */
function gapsOf(/** @type {NightFrames} */ { frames }) {
  /** @type {number[]} */
  const switches = []
  /** @type {number[][]} */
  const turns = [[]]
  frames.forEach((frame, i) => {
    const before = frames[i - 1]
    if (!before) return
    const changed = before.target !== frame.target
    if (changed) turns.push([])
    // Two names that match no target may be the same or not.
    if (before.target === null && !changed) return
    const gap = (Date.parse(frame.start) - Date.parse(before.start)) / 1000 - before.seconds
    // Frames that overlap come from two cameras.
    if (gap < 0 || gap > GAP_LIMIT_MINUTES * 60) return
    if (changed) switches.push(gap)
    else turns.at(-1)?.push(gap)
  })
  return { switches, turns }
}

/** The pauses that could be refocusing. The longest of a turn could be the meridian flip, so it is left out. */
const refocusesIn = (/** @type {number[]} */ gaps, /** @type {number} */ pause) =>
  gaps
    .filter((gap) => gap >= pause)
    .sort((a, b) => a - b)
    .slice(0, -1)

/**
 * @param {NightFrames[]} nights  frames in time order
 * @returns {MeasuredOverhead}
 */
export function measureOverhead(nights) {
  const all = nights.map(gapsOf)
  const within = all.flatMap(({ turns }) => turns.flat())
  const settings = all.map(({ switches }) => switches.map((gap) => gap / 60)).filter((list) => list.length)
  const setupMin = measured(settings.flat(), settings.length)
  if (!within.length) return { setupMin, gapSec: measured([], 0), refocusMin: measured([], 0) }

  const longer = Math.max(PAUSE_SEC, PAUSE_TIMES * median(within))
  const common = within.filter((gap) => gap >= longer).length > PAUSE_SHARE * within.length
  const pause = common ? Infinity : longer

  // Dithering often comes only every few frames, so each night gives its mean, not its median.
  const usual = all
    .map(({ turns }) => turns.flat().filter((gap) => gap < pause))
    .filter((gaps) => gaps.length)
    .map(mean)
  const gapSec = measured(usual, usual.length)

  // The usual gap is allowed for after every frame, so only the time beyond it is the refocus.
  const usualGap = gapSec.value ?? 0
  const refocuses = all.map(({ turns }) => turns.flatMap((gaps) => refocusesIn(gaps, pause))).filter((list) => list.length)
  const refocusMin = measured(
    refocuses.flat().map((gap) => (gap - usualGap) / 60),
    refocuses.length,
  )
  const middle = median(refocuses.flat())
  const alike = refocuses.flat().filter((gap) => Math.abs(gap - middle) <= middle / 2).length
  const clear = alike > 0 && alike >= ALIKE_SHARE * refocuses.flat().length
  if (!clear && usual.length >= NIGHTS_NEEDED) return { setupMin, gapSec, refocusMin: { value: null, nights: 0, why: 'unclear' } }
  return { setupMin, gapSec, refocusMin }
}

/**
 * @param {MeasuredOverhead} measuredTimes
 * @param {readonly string[]} [guesses]  the timings to leave at their guess
 * @returns {Allowances}
 */
export function allowancesFrom(measuredTimes, guesses = []) {
  const use = (/** @type {Timing} */ timing) =>
    measuredTimes[timing].why === null && !guesses.includes(timing) ? measuredTimes[timing].value : null
  return { setupMin: use('setupMin') ?? GUESSES.setupMin, gapSec: use('gapSec'), refocusMin: use('refocusMin') }
}

/**
 * @param {Allowances['gapSec']} gapSec
 * @param {number} subSec  seconds of one exposure
 * @returns {number} the share of each exposure to add for dithering and downloads
 */
export function overheadShare(gapSec, subSec) {
  return gapSec === null ? OVERHEAD : gapSec / subSec
}

/**
 * What `shotsFor` needs, put together in one place so that every screen counts frames alike.
 * @param {{ subSec: number, dropC: number, rig: import('./gear.js').Rig, allowances: Allowances }} options
 * @returns {Parameters<typeof import('./frames.js').shotsFor>[1]}
 */
export function countOptions({ subSec, dropC, rig, allowances }) {
  return {
    subSec,
    dropC,
    rig: { refocusEveryC: rig.refocusEveryC, refocusMin: allowances.refocusMin ?? rig.refocusMin },
    setupMin: allowances.setupMin,
    overhead: overheadShare(allowances.gapSec, subSec),
  }
}
