/** What the gallery of targets is narrowed by, and the words for it. */
import { MIN_WINDOW_MINUTES } from './tonight.js'

/** @typedef {import('./tonight.js').ClearTarget} ClearTarget */
/** @typedef {import('./target.js').TargetType} TargetType */
/**
 * @typedef {object} GalleryFilters
 * @property {string} filterId  the filter a target is best with, or '' for any
 * @property {number} minHours  the least time it can be shot that night, 0 for any
 * @property {TargetType | ''} type  '' for any
 */

/** @type {GalleryFilters} */
export const NO_FILTERS = Object.freeze({ filterId: '', minHours: 0, type: '' })

/** The hours offered. Every target listed has at least MIN_WINDOW_MINUTES, so they start above that. */
export const HOUR_CHOICES = [2, 3, 4, 6]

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

/**
 * @param {ClearTarget[]} rows
 * @param {GalleryFilters} filters
 * @returns {ClearTarget[]} those that match every filter chosen, in the same order
 */
export function filterTargets(rows, { filterId, minHours, type }) {
  return rows.filter(
    (row) =>
      (!filterId || row.filter.id === filterId) &&
      availableMinutes(row) >= minHours * 60 &&
      (!type || row.target.type === type),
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
export function describeFilters({ filterId, minHours, type }, filters) {
  const names = []
  if (filterId) names.push(filters.find(({ id }) => id === filterId)?.name ?? filterId)
  if (minHours > 0) names.push(hoursLabel(minHours))
  if (type) names.push(TYPE_NAMES[type])
  return names
}
