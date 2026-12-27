import { treeAltitude } from './horizon.js'

/** The drawing's width on a laptop. Wider than this, it is scaled up whole. */
const FULL_WIDTH = 770
/** Room beside the plot for the degree marks and half of the last compass letter. */
const MARGINS = 50
/** Closer than this, 12px names such as NW run into their neighbors. */
const LABEL_SPACING = 24

const NAMES = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N']

/**
 * How to draw the horizon chart at the width it is shown. Up to the full width one unit is one
 * screen pixel, so the labels don't shrink with the screen, and the plot keeps a usable height.
 * @param {number} width  in CSS pixels
 * @returns {{ viewWidth: number, plotWidth: number, plotHeight: number, compass: { name: string, x: number }[] }}
 */
export function horizonLayout(width) {
  const viewWidth = Math.min(FULL_WIDTH, Math.max(width, 2 * MARGINS))
  const plotWidth = viewWidth - MARGINS
  const plotHeight = Math.max(150, plotWidth / 4)
  const compass = NAMES.map((name, i) => ({ name, x: (i * plotWidth) / 8 }))
  return {
    viewWidth,
    plotWidth,
    plotHeight,
    compass: plotWidth / 8 < LABEL_SPACING ? compass.filter((_, i) => i % 2 === 0) : compass,
  }
}

/** Narrower than this, the editor shows part of the circle, so points are far enough apart to touch. */
const ZOOM_BELOW = 600
const ZOOMED_SPAN = 90

/**
 * How to draw the chart a tree line is edited on. Its margins hold the labels, and half of a touch
 * area around a point at an edge.
 * @param {number} width  in CSS pixels
 * @returns {{ width: number, height: number, left: number, top: number, plotWidth: number, plotHeight: number, span: number }}
 *   span is the degrees of direction shown at once
 */
export function editorLayout(width) {
  const left = 40
  const top = 24
  const plotHeight = 300
  return {
    width,
    height: top + plotHeight + 34,
    left,
    top,
    plotWidth: Math.max(1, width - left - 24),
    plotHeight,
    span: width < ZOOM_BELOW ? ZOOMED_SPAN : 360,
  }
}

const wrap360 = (/** @type {number} */ deg) => ((deg % 360) + 360) % 360

/**
 * @param {number} from  the direction at the left edge
 * @param {number} span  degrees shown
 * @returns {{ offset: number, label: string }[]} marks along the bottom, offset in degrees from the left
 */
export function editorTicks(from, span) {
  const every = span < 360 ? [30, 45] : [45]
  // Counted in whole directions, since the left edge can be between two.
  const first = Math.ceil(from)
  return Array.from({ length: Math.floor(from + span) - first + 1 }, (_, i) => first + i)
    .map((az) => ({ offset: az - from, az: wrap360(az) }))
    .filter(({ az }) => every.some((step) => az % step === 0))
    .map(({ offset, az }) => ({ offset, label: az % 45 ? `${az}°` : (NAMES[az / 45] ?? '') }))
}

/**
 * The tree line across the view.
 * @param {import('./horizon.js').HorizonPoint[]} points sorted by direction
 * @param {number} from  the direction at the left edge
 * @param {number} span  degrees shown
 * @returns {{ offset: number, alt: number }[]} from the left edge to the right
 */
export function outline(points, from, span) {
  const inside = points
    .map(({ az, alt }) => ({ offset: wrap360(az - from), alt }))
    .filter(({ offset }) => offset > 0 && offset < span)
    .sort((a, b) => a.offset - b.offset)
  return [
    { offset: 0, alt: treeAltitude(points, from) },
    ...inside,
    // Just short of the edge, so a step there is drawn as the line comes to it.
    { offset: span, alt: treeAltitude(points, from + span - 1e-6) },
  ]
}

/**
 * @param {number} from  the direction at the left edge
 * @param {number} span  degrees shown
 * @param {number} az  a direction that should be in view
 * @returns {number} the direction to put at the left edge
 */
export function viewShowing(from, span, az) {
  return wrap360(az - from) <= span ? from : wrap360(az - span / 2)
}
