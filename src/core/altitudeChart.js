import { treeAltitude } from './horizon.js'
import { STEP_MINUTES, limitAlt } from './sky.js'
import { clockTime } from './tonight.js'

/** Room beside the plot for the degree marks on the left and, on the right, a time written after a window. */
const LEFT = 32
const RIGHT = 14

/** A character's width in the 11 px text of a time axis, on the generous side for digits and capitals. */
const CHAR = 6.5
/** The least room between two labels on an axis, in pixels. */
const GAP = 4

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

/**
 * @typedef {object} AxisMark
 * @property {Date} time
 * @property {number} at  the share of the way from dark to dawn
 * @property {'dark' | 'hour' | 'dawn'} kind
 * @property {string} label
 * @property {boolean} fits  whether there is room to write the label; an hour without keeps its line
 */

/**
 * The marks on a chart's time axis: dark and dawn at its ends, and the hours between on the site's
 * clock, every one where there is room and otherwise every two. The ends are always labeled. An
 * hour whose label would touch another isn't.
 * @param {import('./sky.js').Night} night
 * @param {string} timeZone
 * @param {number} width  of the plot, in CSS pixels
 * @returns {AxisMark[]}
 */
export function hourAxis(night, timeZone, width) {
  const { start, end } = night
  const share = (/** @type {Date} */ time) => (+time - +start) / (+end - +start)
  const wide = (/** @type {string} */ label) => label.length * CHAR
  const dark = `Dark ${clockTime(start, timeZone)}`
  const dawn = `Dawn ${clockTime(end, timeZone)}`

  /** How far along the axis the last label written reaches, and where dawn's begins. */
  let taken = wide(dark)
  const last = width - wide(dawn)

  const hours = clockTicks(night, timeZone, width < 600 ? 2 : 1)
    .filter((time) => time > start && time < end)
    .map((time) => {
      const label = clockTime(time, timeZone).replace(':00', '')
      const at = share(time)
      const left = at * width - wide(label) / 2
      const right = left + wide(label)
      const fits = left >= taken + GAP && right <= last - GAP
      if (fits) taken = right
      return { time, at, kind: /** @type {const} */ ('hour'), label, fits }
    })

  return [
    { time: start, at: 0, kind: 'dark', label: dark, fits: true },
    ...hours,
    { time: end, at: 1, kind: 'dawn', label: dawn, fits: true },
  ]
}
