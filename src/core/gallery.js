/** What the gallery of targets is narrowed by, and the words for it. */
import { MIN_WINDOW_MINUTES } from './tonight.js'

/** @typedef {import('./tonight.js').ClearTarget} ClearTarget */
/** @typedef {import('./target.js').TargetType} TargetType */
/**
 * @typedef {object} GalleryFilters
 * @property {string} name  part of any of a target's names, '' for any
 * @property {string} filterId  the filter a target is best with, or '' for any
 * @property {number} minHours  the least time it can be shot that night, or on all the nights together, 0 for any
 * @property {TargetType | ''} type  '' for any
 * @property {boolean} [unshot]  only those with no hours collected
 */

/** @type {GalleryFilters} */
export const NO_FILTERS = Object.freeze({ name: '', filterId: '', minHours: 0, type: '' })

/** The hours offered. Every target listed has at least MIN_WINDOW_MINUTES, so they start above that. */
const HOUR_CHOICES = [2, 3, 4, 6]
/** Offered as well for a run of nights, where the hours add up. */
const RUN_HOUR_CHOICES = [10, 15, 20, 30, 40]

/**
 * @param {number} chosen  offered even when it was chosen for more nights
 * @param {boolean} several  whether the hours are those of several nights
 * @returns {number[]} the least hours to choose from, fewest first
 */
export function hourChoices(chosen, several) {
  const offered = several ? [...HOUR_CHOICES, ...RUN_HOUR_CHOICES] : HOUR_CHOICES
  return offered.includes(chosen) || !chosen ? offered : [...offered, chosen]
}

export const NOT_SHOT = 'Not shot yet'

/** @type {Record<TargetType, string>} */
export const TYPE_NAMES = {
  emission: 'Emission nebula',
  planetary: 'Planetary nebula',
  snr: 'Supernova remnant',
  reflection: 'Reflection nebula',
  galaxy: 'Galaxy',
  cluster: 'Star cluster',
}

/**
 * @param {Pick<ClearTarget, 'windows'>} row
 * @returns {number} the minutes in stretches long enough to use, as the score counts them
 */
export function availableMinutes({ windows }) {
  return windows.reduce((sum, w) => sum + (w.minutes >= MIN_WINDOW_MINUTES ? w.minutes : 0), 0)
}

/** Case, spaces, hyphens and apostrophes don't count, so "ngc7000" finds "NGC 7000". */
const plain = (/** @type {string} */ name) => name.toLowerCase().replace(/[\s\-'’]/g, '')

/**
 * Search by any of an item's names. A whole name comes first, so that "M1" leads with M1 and not M101.
 * @template T
 * @param {T[]} items
 * @param {(item: T) => string[]} namesOf
 * @param {string} query  part of a name
 * @returns {T[]} those with it in a name, otherwise in the same order
 */
export function findByName(items, namesOf, query) {
  const wanted = plain(query)
  if (!wanted) return items
  const found = items.filter((item) => namesOf(item).some((name) => plain(name).includes(wanted)))
  const whole = new Set(found.filter((item) => namesOf(item).some((name) => plain(name) === wanted)))
  return [...whole, ...found.filter((item) => !whole.has(item))]
}

/**
 * @template {ClearTarget} T
 * @param {T[]} rows
 * @param {GalleryFilters} filters
 * @returns {T[]} those that match every filter chosen, in the same order, except that one
 *   searched for by its whole name comes first
 */
export function filterTargets(rows, { name, filterId, minHours, type, unshot }) {
  return findByName(rows, (row) => row.target.names, name).filter(
    (row) =>
      (!filterId || row.filter.id === filterId) &&
      availableMinutes(row) >= minHours * 60 &&
      (!type || row.target.type === type) &&
      (!unshot || !row.progress?.hours),
  )
}

/**
 * @param {number} hours
 * @returns {string}
 */
export function hoursLabel(hours) {
  return `${hours} hours or more`
}

/**
 * @param {GalleryFilters} chosen
 * @param {import('./gear.js').Filter[]} filters  every filter known
 * @returns {string[]} a name for each filter in use
 */
export function describeFilters({ name, filterId, minHours, type, unshot }, filters) {
  const names = []
  if (name.trim()) names.push(`“${name.trim()}”`)
  if (filterId) names.push(filters.find(({ id }) => id === filterId)?.name ?? filterId)
  if (minHours > 0) names.push(hoursLabel(minHours))
  if (type) names.push(TYPE_NAMES[type])
  if (unshot) names.push(NOT_SHOT)
  return names
}
