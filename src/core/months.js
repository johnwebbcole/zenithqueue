/** Which months suit a target, from the trees alone: the moon moves too much to be a season. */
import { clearWindows, nightOf, trackTarget } from './sky.js'

/**
 * @typedef {object} MonthTime
 * @property {number} month  1 to 12
 * @property {number | null} minutes  in the longest clear window of the night of the 15th, or null
 *   when it never gets fully dark
 */

/**
 * @param {{ ra: number, dec: number }} target
 * @param {{
 *   site: import('./sky.js').Site,
 *   trees: import('./horizon.js').HorizonPoint[],
 *   limits: { minAltDeg: number, marginDeg: number },
 *   year: number,
 * }} options
 * @returns {MonthTime[]} January first
 */
export function monthsFor(target, { site, trees, limits, year }) {
  return Array.from({ length: 12 }, (_, index) => {
    const month = index + 1
    const night = nightOf(`${year}-${String(month).padStart(2, '0')}-15`, site)
    if (!night) return { month, minutes: null }
    const windows = clearWindows(trackTarget(target, site, night.start, night.end), trees, limits)
    return { month, minutes: Math.max(0, ...windows.map((window) => window.minutes)) }
  })
}
