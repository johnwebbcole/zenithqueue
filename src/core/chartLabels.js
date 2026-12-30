/** A label's size in pixels, on the generous side for 11 px text. */
const CHAR = 6.5
const PAD = 4
const TALL = 14
/** Room kept between a label and a line, for the line's own width. */
const GAP = 3
/** How far along a line to step when looking for room. */
const STEP = 4

/**
 * @typedef {{ x: number, y: number }} Point  in pixels from the chart's top left
 * @typedef {{ left: number, top: number, width: number, height: number }} Box
 */

/**
 * The highest and lowest a line gets between two places across the chart.
 * @param {Point[]} line  in order across the chart
 * @param {number} from
 * @param {number} to
 * @returns {{ min: number, max: number } | null} null where the line doesn't reach
 */
function span(line, from, to) {
  let min = Infinity
  let max = -Infinity
  for (let i = 1; i < line.length; i++) {
    const a = /** @type {Point} */ (line[i - 1])
    const b = /** @type {Point} */ (line[i])
    const start = Math.max(from, a.x)
    const end = Math.min(to, b.x)
    if (start > end) continue
    for (const x of [start, end]) {
      const y = b.x === a.x ? a.y : a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x)
      min = Math.min(min, y)
      max = Math.max(max, y)
    }
  }
  return min > max ? null : { min, max }
}

/** @type {(box: Box, line: Point[]) => boolean} */
const crosses = (box, line) => {
  const found = span(line, box.left - GAP, box.left + box.width + GAP)
  return !!found && found.max > box.top - GAP + 1 && found.min < box.top + box.height + GAP - 1
}

/** @type {(a: Box, b: Box) => boolean} */
const overlaps = (a, b) =>
  a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height

/**
 * Where to write the names on one of Tonight's charts, in pixels: the lowest altitude beside its
 * line and the moon beside its curve, above where there is room and otherwise below. A name that
 * would cover a line, the other name or run off the chart is left out.
 * @param {{
 *   width: number,
 *   height: number,
 *   floorDeg: number,
 *   curve: { x: number, alt: number }[],
 *   moon: { x: number, alt: number }[],
 * }} chart  `x` is the share of the way across, and `height` shows 90°
 * @returns {{ floor: Box | null, moon: Box | null }}
 */
export function placeLabels({ width, height, floorDeg, curve, moon }) {
  const y = (/** @type {number} */ alt) => height * (1 - alt / 90)
  const toPixels = (/** @type {{ x: number, alt: number }[]} */ line) => line.map((p) => ({ x: p.x * width, y: y(p.alt) }))
  const target = toPixels(curve)
  const moonLine = toPixels(moon)
  const floorLine = [
    { x: 0, y: y(floorDeg) },
    { x: width, y: y(floorDeg) },
  ]

  /**
   * @param {string} text
   * @param {Point[]} along  the line the name belongs to
   * @param {Point[][]} avoid  the other lines
   * @param {Box | null} taken
   * @returns {Box | null}
   */
  const beside = (text, along, avoid, taken) => {
    const wide = Math.ceil(text.length * CHAR) + PAD
    for (const above of [true, false]) {
      for (let left = 0; left + wide <= width; left += STEP) {
        const found = span(along, left, left + wide)
        // The line has to run under the whole name, on the chart.
        if (!found || found.max >= height) continue
        if (!span(along, left, left) || !span(along, left + wide, left + wide)) continue
        const top = above ? found.min - GAP - TALL : found.max + GAP
        if (top < 0 || top + TALL > height) continue
        const box = { left, top, width: wide, height: TALL }
        if (avoid.some((line) => crosses(box, line)) || (taken && overlaps(box, taken))) continue
        return box
      }
    }
    return null
  }

  const floor = beside(`${floorDeg}° lowest`, floorLine, [target, moonLine], null)
  return { floor, moon: beside('Moon', moonLine, [target, floorLine], floor) }
}
