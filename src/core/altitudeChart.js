import { treeAltitude } from './horizon.js'
import { STEP_MINUTES, limitAlt } from './sky.js'

/** Room beside the plot for the degree marks on the left and the last time on the right. */
const LEFT = 32
const RIGHT = 14

/**
 * @typedef {object} CurvePoint
 * @property {Date} time
 * @property {number} alt  the target's altitude
 * @property {number} treeAlt  the trees in the target's direction at this time
 * @property {number} limit  the lowest altitude that is clear there
 */

/**
 * What to draw for a target's night: its altitude against the trees in its direction.
 * @param {import('./sky.js').TrackPoint[]} track
 * @param {import('./horizon.js').HorizonPoint[]} trees
 * @param {{ minAltDeg: number, marginDeg: number }} limits
 * @returns {CurvePoint[]}
 */
export function altitudeCurve(track, trees, limits) {
  return track.map(({ time, alt, az }) => ({
    time,
    alt,
    treeAlt: treeAltitude(trees, az),
    limit: limitAlt(trees, az, limits),
  }))
}

/**
 * How to draw the altitude chart at the width it is shown, one unit to a screen pixel. A chart
 * not yet laid out measures 0 wide, so the width is held at a minimum that leaves a plot.
 * @param {number} width  in CSS pixels
 * @returns {{ viewWidth: number, left: number, right: number, plotWidth: number }}
 */
export function altitudeLayout(width) {
  const viewWidth = Math.max(width, 2 * (LEFT + RIGHT))
  return { viewWidth, left: LEFT, right: RIGHT, plotWidth: viewWidth - LEFT - RIGHT }
}

/**
 * The times during a night that fall on an hour of the site's clock.
 * @param {import('./sky.js').Night} night
 * @param {string} timeZone
 * @param {number} everyHours  2 marks 8 PM, 10 PM and so on
 * @returns {Date[]}
 */
export function clockTicks({ start, end }, timeZone, everyHours) {
  const format = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
  const step = STEP_MINUTES * 60_000
  /** @type {Date[]} */
  const ticks = []
  for (let t = Math.ceil(+start / step) * step; t <= +end; t += step) {
    const part = Object.fromEntries(format.formatToParts(t).map(({ type, value }) => [type, Number(value)]))
    if (part.minute === 0 && (part.hour ?? 0) % everyHours === 0) ticks.push(new Date(t))
  }
  return ticks
}
