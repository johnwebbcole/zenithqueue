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
