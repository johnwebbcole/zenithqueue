/** A run of nights: which are chosen, and which targets make the most of them. */
import { isClear } from './forecast.js'
import { availableMinutes } from './gallery.js'
import { averageScore, withProgress } from './score.js'
import { addDays } from './tonight.js'

/** @typedef {import('./tonight.js').ClearTarget} ClearTarget */
/**
 * The nights set by hand: true for ticked, false for not. One that isn't here is at its default. A
 * night set back by hand stays here, so that a forecast can tell it from one never touched.
 * @typedef {Record<string, boolean>} Ticks
 */
/** @typedef {{ last: string, ticks: Ticks }} NightRun  what is chosen beyond the first night */
/**
 * One night of a run, by the evening's date. `cloud` is there once a forecast is in use: its average
 * in percent, or null for a night with none.
 * @typedef {{ date: string, ticked: boolean, cloud?: number | null }} Evening
 */
/** @typedef {{ night: import('./sky.js').Night | null, rows: ClearTarget[] }} NightRows  what one night has, in any order */
/** @typedef {ClearTarget & { nights: { date: string, minutes: number | null }[] }} RunTarget
 *   A target across a run. `windows` holds those of every ticked night together, `score` is the
 *   average over the nights it can be shot, and `nights` has the usable minutes of each night of the
 *   run, or null for one not ticked. The best filter depends on the target and the wheel, so it is the
 *   same every night. */

/** The most nights in one run. Further ahead no forecast helps. */
export const MAX_NIGHTS = 14
/** The nights a new run starts with. */
export const FIRST_NIGHTS = 5

/**
 * @param {string} first  the evening's date, or '' for none
 * @param {string} last  taken as the first when it comes before it
 * @returns {string[]} each evening's date, up to MAX_NIGHTS of them
 */
export function nightsFrom(first, last) {
  if (!first) return []
  const dates = [first]
  // Dates written this way sort as they fall.
  for (let next = addDays(first, 1); next <= last && dates.length < MAX_NIGHTS; next = addDays(next, 1)) dates.push(next)
  return dates
}

/**
 * @param {string} first
 * @param {NightRun | null | undefined} run
 * @param {import('./forecast.js').Clouds} [clouds]  the forecast, which ticks the clear nights and
 *   leaves the cloudy ones. A night set by hand stays as set.
 * @returns {Evening[]} one ticked night when there is no run, or when it is over
 */
export function eveningsOf(first, run, clouds = {}) {
  const dates = nightsFrom(first, run?.last ?? first)
  // A single night has no box to tick.
  if (!run || dates.length < 2) return dates.map((date) => ({ date, ticked: true }))
  return dates.map((date) => {
    const cloud = clouds[date]
    // Without a forecast a night starts ticked.
    const ticked = run.ticks[date] ?? (cloud == null || isClear(cloud))
    return { date, ticked, ...(cloud !== undefined && { cloud }) }
  })
}

/**
 * @param {NightRun} run
 * @param {{ from: string, to: string }} moved  the first night before and after
 * @returns {NightRun | null} as many nights from the new first one, or null for a run that was over
 */
export function movedRun({ last, ticks }, { from, to }) {
  const count = nightsFrom(from, last).length
  return count < 2 ? null : { last: addDays(to, count - 1), ticks }
}

/**
 * @param {import('./target.js').Target[]} targets
 * @param {(Evening & { found?: NightRows })[]} evenings  a ticked night without `found` counts as having nothing
 * @param {Record<string, import('./score.js').Progress>} [progress]  by target id
 * @returns {RunTarget[]} those that can be shot on a ticked night, by each night's clear time times
 *   its score, added up (D-45). More clear time breaks a tie. One ticked night keeps that night's own
 *   order, by score.
 */
export function totalNights(targets, evenings, progress = {}) {
  const nights = evenings.map(({ date, ticked, found }) => ({
    date,
    ticked,
    byId: new Map(ticked ? found?.rows.map((row) => [row.target.id, row]) : []),
  }))
  const byScore = nights.filter(({ ticked }) => ticked).length === 1
  return targets
    .flatMap((target) => {
      const rows = nights.flatMap(({ byId }) => byId.get(target.id) ?? [])
      const [first] = rows
      if (!first) return []
      const made = progress[target.id]
      const scores = rows.map(({ score }) => withProgress(score, made))
      /** @type {RunTarget} */
      const total = {
        target,
        filter: first.filter,
        mosaic: first.mosaic,
        tooSmall: first.tooSmall,
        windows: rows.flatMap(({ windows }) => windows),
        score: averageScore(scores),
        nights: nights.map(({ date, ticked, byId }) => {
          const row = byId.get(target.id)
          return { date, minutes: ticked ? (row ? availableMinutes(row) : 0) : null }
        }),
        ...(made && { progress: made }),
      }
      const worth = rows.reduce((sum, row, i) => sum + availableMinutes(row) * (scores[i]?.total ?? 0), 0)
      return [{ total, worth, minutes: availableMinutes(total) }]
    })
    .sort((a, b) =>
      byScore ? b.total.score.total - a.total.score.total : b.worth - a.worth || b.minutes - a.minutes,
    )
    .map(({ total }) => total)
}
