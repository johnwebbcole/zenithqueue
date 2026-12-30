/**
 * @typedef {object} Mark  one thing drawn on a chart or its bar, as its key names it
 * @property {'target' | 'thick' | 'trees' | 'moon' | 'margin' | 'floor' | 'clear-band' | 'clear' | 'planned' | 'flip'} id
 *   which sample to draw
 * @property {string} label
 */

/** Words shared by Tonight and a target's page, so a mark means the same on both. */
const CLEAR = 'Clear to shoot'
const TREES = 'Trees in its direction'
const lowest = (/** @type {number} */ deg) => `Lowest altitude, ${deg}°`

/**
 * The marks on Tonight: those of the charts, when they are drawn, then those of the bars.
 * @param {{ chart?: { minAltDeg: number, moonUp: boolean }, flips: boolean }} shown
 * @returns {Mark[]}
 */
export function timelineMarks({ chart, flips }) {
  /** @type {Mark[]} */
  const marks = []
  if (chart) {
    marks.push({ id: 'target', label: 'Target' }, { id: 'thick', label: 'Target while planned' })
    marks.push({ id: 'trees', label: TREES })
    if (chart.moonUp) marks.push({ id: 'moon', label: 'Moon' })
    marks.push({ id: 'floor', label: lowest(chart.minAltDeg) })
  }
  marks.push({ id: 'clear', label: CLEAR }, { id: 'planned', label: 'Planned, the first 10 minutes of each turn for setup' })
  if (flips) marks.push({ id: 'flip', label: 'Meridian flip' })
  return marks
}

/**
 * The marks on the chart of a target's page.
 * @param {{ name: string, minAltDeg: number, marginDeg: number }} shown
 * @returns {Mark[]}
 */
export function targetMarks({ name, minAltDeg, marginDeg }) {
  return [
    { id: 'target', label: name },
    { id: 'clear-band', label: CLEAR },
    { id: 'trees', label: TREES },
    { id: 'margin', label: `${marginDeg}° margin above the trees` },
    { id: 'floor', label: lowest(minAltDeg) },
  ]
}
