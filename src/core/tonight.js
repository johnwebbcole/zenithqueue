import { frameArcmin } from './gear.js'
import { clearWindows, trackTarget } from './sky.js'

/** @typedef {import('./sky.js').Site} Site */
/** @typedef {import('./sky.js').Night} Night */
/** @typedef {import('./target.js').Target} Target */
/**
 * @typedef {object} ClearTarget
 * @property {Target} target
 * @property {import('./sky.js').ClearWindow[]} windows  every window of the night, short ones too
 * @property {boolean} mosaic  larger than the rig's frame
 */

/** How far above the trees a target has to be. */
export const MARGIN_DEG = 2
/** A target needs one stretch at least this long. */
export const MIN_WINDOW_MINUTES = 90

/** The frame can be turned to suit the target, so compare long side with long side. */
const needsMosaic = (/** @type {Target} */ target, /** @type {import('./gear.js').Rig} */ rig) => {
  const [width, height] = frameArcmin(rig)
  const [long, short] = target.sizeArcmin
  return long > Math.max(width, height) || short > Math.min(width, height)
}

const longest = (/** @type {ClearTarget} */ { windows }) => Math.max(...windows.map((w) => w.minutes))

/**
 * One target through one night: its track, the windows worked out from that track, and
 * whether it fits the frame.
 * @param {Target} target
 * @param {object} options
 * @param {Site} options.site
 * @param {import('./horizon.js').HorizonPoint[]} options.trees
 * @param {import('./gear.js').Rig} options.rig
 * @param {Night} options.night
 * @returns {ClearTarget & { track: import('./sky.js').TrackPoint[], limits: { minAltDeg: number, marginDeg: number } }}
 */
export function targetNight(target, { site, trees, rig, night }) {
  const limits = { minAltDeg: rig.minAltDeg, marginDeg: MARGIN_DEG }
  const track = trackTarget(target, site, night.start, night.end)
  return { target, track, limits, windows: clearWindows(track, trees, limits), mosaic: needsMosaic(target, rig) }
}

/**
 * The targets clear for long enough in one stretch of the night, longest stretch first.
 * @param {Target[]} targets
 * @param {object} options
 * @param {Site} options.site
 * @param {import('./horizon.js').HorizonPoint[]} options.trees
 * @param {import('./gear.js').Rig} options.rig
 * @param {Night} options.night
 * @returns {ClearTarget[]}
 */
export function clearTargets(targets, options) {
  return targets
    .map((target) => {
      const { windows, mosaic } = targetNight(target, options)
      return { target, windows, mosaic }
    })
    .filter((row) => longest(row) >= MIN_WINDOW_MINUTES)
    .sort((a, b) => longest(b) - longest(a))
}

/**
 * The evening's date of the night to plan. Before noon at the site, that is still the night
 * that began yesterday.
 * @param {Date} now
 * @param {Site} site
 * @returns {string} YYYY-MM-DD
 */
export function tonightAt(now, site) {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone: site.tz,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    hourCycle: 'h23',
  })
  const part = Object.fromEntries(format.formatToParts(now).map(({ type, value }) => [type, Number(value)]))
  const { year = 0, month = 1, day = 1, hour = 0 } = part
  // Step back on the calendar, not by hours, so daylight saving changes don't matter.
  return new Date(Date.UTC(year, month - 1, hour < 12 ? day - 1 : day)).toISOString().slice(0, 10)
}

/**
 * A time as the clock at the site shows it, whatever the device's time zone.
 * @param {Date} time
 * @param {string} timeZone
 * @returns {string} such as 12:40 AM
 */
export function clockTime(time, timeZone) {
  const format = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' })
  // Some engines put a narrow no-break space before AM and PM.
  return format.format(time).replace(/\s/g, ' ')
}
