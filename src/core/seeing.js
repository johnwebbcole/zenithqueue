/**
 * The seeing through a night, to go under a chart of it with the cloud. Where the values came from is
 * no business of this file: whoever holds some passes a way to look them up by the hour.
 */
import { cellHours } from './forecast.js'

/** @typedef {import('./forecast.js').SkyRow} SkyRow */

/** The scale's words, by value. 0 isn't seeing at all: it is cloudy then. */
const WORDS = ['cloudy', 'very bad', 'poor', 'average', 'good', 'excellent']
/** @type {(import('./forecast.js').SkyCell['band'])[]} */
const BANDS = ['cloudy', 'poor', 'poor', 'fair', 'good', 'good']

/** What to say in place of a row with nothing in it. */
export const SEEING_NONE = {
  outside: 'No seeing forecast here: it covers only North America',
  asking: 'Fetching the forecast…',
  far: 'No forecast: it reaches about 3 days ahead',
  over: 'No forecast: this night is over',
  connection: 'No forecast: its service couldn’t be reached',
  answer: 'No forecast: its service sent no usable answer',
  unasked: 'No forecast: none has been fetched yet',
}

/**
 * @param {unknown} value
 * @returns {value is number} whether it is on the scale: 0 cloudy, then 1 very bad to 5 excellent
 */
export const isSeeingValue = (value) => Number.isInteger(value) && Number(value) >= 0 && Number(value) < WORDS.length

/**
 * Only for looking at: it never marks the night's seeing, and scores and plans don't use it (D-23).
 * @param {import('./sky.js').Night} night
 * @param {(time: number) => number | null} valueAt  the value for a whole hour, or null with none
 * @param {string} none  what to say with no value for any hour
 * @returns {SkyRow}
 */
export function seeingRow(night, valueAt, none) {
  const cells = cellHours(night).map(({ at, from, to }) => ({ from, to, value: valueAt(at) }))
  const known = cells.flatMap(({ value }) => (value === null ? [] : [value]))
  if (!known.length) return { label: 'Seeing', cells: [], summary: none }
  const seen = known.filter((value) => value > 0)
  const [worst, best] = [Math.min(...seen), Math.max(...seen)]
  const range = (/** @type {string | number | undefined} */ from, /** @type {string | number | undefined} */ to) =>
    from === to ? `${from}` : `${from} to ${to}`
  const words = seen.length
    ? `${range(WORDS[worst], WORDS[best])}, ${range(worst, best)} of 5` +
      (seen.length < known.length ? ', cloudy for part of the night' : '')
    : 'cloudy, so there is no seeing to give'
  return {
    label: 'Seeing',
    cells: cells.map(({ from, to, value }) => ({
      from,
      to,
      text: value ? `${value}` : '',
      band: value === null ? null : (BANDS[value] ?? null),
    })),
    summary: words + (known.length < cells.length ? ', no forecast for part of the night' : ''),
  }
}
