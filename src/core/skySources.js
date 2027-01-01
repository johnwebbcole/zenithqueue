/**
 * Which service fills each row under a chart for someone with their own Astrospheric key. A row comes
 * whole from one service and names it, since the two kinds of transparency run opposite ways.
 */
import { isAskDue, reaches, transparencyRow } from './astrospheric.js'
import { ageText, cloudRow, hoursOf, skyOver } from './forecast.js'
import { isOver } from './geomet.js'
import { seeingRow } from './seeing.js'

/** @typedef {import('./forecast.js').SkyRow} SkyRow */
/** @typedef {import('./sky.js').Night} Night */
/** @typedef {{ held: import('./astrospheric.js').HeldOwn | null, failure: import('./astrospheric.js').OwnFailure | null }} Own
 *   What is held from Astrospheric for the place, and why its last try failed, if it did. */

/** Each row's place among an hour's values, and its name. */
const ROWS = /** @type {const} */ (['cloud', 'transparency', 'seeing'])

/** @type {Record<import('./astrospheric.js').OwnFailure, string>} */
export const OWN_FAILED = {
  connection: 'Astrospheric couldn’t be reached.',
  answer: 'Astrospheric sent no usable answer.',
  refused: 'Astrospheric didn’t accept this key.',
  credits: 'Astrospheric says this key has no credits left.',
  busy: 'Astrospheric is taking no more requests for now.',
  outside: 'Astrospheric doesn’t cover this place.',
}

/** @returns {boolean[]} whether what is held can fill each row: it has some of it, and goes to the night's end */
function filled(/** @type {Night} */ night, /** @type {Own['held']} */ held) {
  const hours = hoursOf(night)
  const ends = !!held?.hours[hours.at(-1) ?? NaN]
  return ROWS.map((_, i) => ends && hours.some((hour) => (held?.hours[hour]?.[i] ?? null) !== null))
}

/**
 * @param {Night} night
 * @param {Own} own
 * @param {number} now
 * @returns {{ needs: { haze: boolean, seeing: boolean }, why: string | null }} `needs` is what to ask of
 *   the free services, which is nothing until Astrospheric has had its turn. `why` says why a row isn't
 *   Astrospheric's, or is null when they all are.
 */
export function sourcesFor(night, { held, failure }, now) {
  const has = filled(night, held)
  const needs = { haze: !!failure || !has[1], seeing: !!failure || !has[2] }
  if (failure) return { needs, why: OWN_FAILED[failure] }
  if (has.every(Boolean)) return { needs, why: null }
  if (has.some(Boolean)) return { needs, why: `Astrospheric gave no ${ROWS.filter((_, i) => !has[i]).join(' or ')} for this night.` }
  if (reaches(night, now) && isAskDue(held, now)) return { needs: { haze: false, seeing: false }, why: 'Asking Astrospheric.' }
  const over = hoursOf(night).every((hour) => isOver(hour, now))
  return {
    needs,
    why: over
      ? 'Astrospheric has nothing saved for this night, which is over.'
      : 'Astrospheric doesn’t reach the end of this night. It goes about 3 days ahead.',
  }
}

const SCALES = { 'Open-Meteo': 'Higher is better. ', Astrospheric: 'Lower is better. ' }

/** @returns {SkyRow} with its source, and which way its scale runs when the sources differ on that */
function named(/** @type {SkyRow} */ row, /** @type {'Astrospheric' | 'Open-Meteo' | 'Canada’s weather service'} */ source) {
  if (!row.cells.length) return row
  const scale = row.label === 'Transparency' && source in SCALES ? SCALES[/** @type {keyof SCALES} */ (source)] : ''
  return { ...row, summary: `${row.summary}. ${scale}From ${source}.` }
}

/**
 * The rows for someone with a key, each from Astrospheric when it can fill it. After a failure the free
 * services come first, and its last answer only fills a row that they can't.
 * @param {{
 *   night: Night,
 *   now: number,
 *   own: Own,
 *   forecast: import('./forecast.js').Forecast | null,
 *   canada: { row: SkyRow, fetched: number | null } | null,
 * }} known  `forecast` is Open-Meteo's, and `canada` the seeing once agreed to
 * @returns {import('./forecast.js').SkyRows}
 */
export function skyFrom({ night, now, own, forecast, canada }) {
  const { held, failure } = own
  const has = filled(night, held)
  const at = (/** @type {number} */ i) => (/** @type {number} */ time) => held?.hours[time]?.[i] ?? null
  const mine = [
    () => cloudRow(night, at(0), ''),
    () => transparencyRow(night, at(1)),
    () => seeingRow(night, at(2), ''),
  ].map((make, i) => (has[i] ? named(make(), 'Astrospheric') : null))

  const [cloud = null, haze = null] = forecast ? skyOver(forecast, night, now).rows : []
  const free = [
    cloud && named(cloud, 'Open-Meteo'),
    haze && named(haze, 'Open-Meteo'),
    canada && named(canada.row, 'Canada’s weather service'),
  ]
  const rows = mine.map((row, i) => {
    const other = free[i] ?? null
    return row && !(failure && other?.cells.length) ? row : other
  })

  const isFree = (/** @type {number} */ i) => !!rows[i]?.cells.length && rows[i] === free[i]
  const notes = [sourcesFor(night, own, now).why]
  if (held?.fetched !== undefined && rows.some((row, i) => row && row === mine[i])) {
    const left = held.credits === undefined ? '' : `, with ${held.credits.toLocaleString('en-US')} credits left this month`
    notes.push(`Astrospheric fetched ${ageText(held.fetched, now)}${left}.`)
  }
  if (forecast && (isFree(0) || isFree(1))) {
    const { fetched, hazeFetched = fetched } = forecast
    notes.push(`Open-Meteo fetched ${ageText(isFree(1) ? Math.min(fetched, hazeFetched) : fetched, now)}.`)
  }
  if (canada && canada.fetched !== null && isFree(2)) notes.push(`Seeing fetched ${ageText(canada.fetched, now)}.`)
  return { rows: rows.filter((row) => row !== null), note: notes.filter(Boolean).join(' ') }
}
