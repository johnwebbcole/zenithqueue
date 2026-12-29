/**
 * The one file that backs up the settings or moves them to another device (D-36). It carries the
 * whole settings object, so fields added later travel with it.
 */
import { isStoredFilter, isStoredRig } from './gear.js'
import { isAngle, isGoal, isGuesses, isSubSec, toSettings } from './settings.js'
import { parseSite, siteFields } from './site.js'

/** @typedef {import('./settings.js').Settings} Settings */
/** @typedef {import('./settings.js').Store} Store */
/** @typedef {{ exported: string, settings: string }} BackupRecord when the last backup was made, and what it held */
/** @typedef {{ settings: Settings, exported: string, error: null } | { settings: null, exported: null, error: string }} ReadBackup */

const APP = 'zenithqueue'
// 2 keeps a list of tree lines. An app that reads only 1 would restore such a file without them,
// so it is told to update instead. Format 1 files are upgraded by `toSettings`.
const FORMAT = 2
const RECORD_KEY = 'zenithqueue.backup'

const NOT_A_BACKUP = 'This isn’t a ZenithQueue backup.'
const NEWER = 'This backup was made by a newer version of ZenithQueue. Update the app, then restore it.'
const DAMAGED = 'This backup is damaged, so it can’t be restored.'

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

/** @param {unknown} site */
function isSite(site) {
  if (site === null) return true
  if (!isObject(site)) return false
  if (typeof site.name !== 'string' || typeof site.tz !== 'string') return false
  if (![site.lat, site.lon, site.elevM].every(Number.isFinite)) return false
  return !parseSite(siteFields(/** @type {import('./sky.js').Site} */ (/** @type {unknown} */ (site)), '')).errors
}

/** @param {unknown} horizon */
function isHorizon(horizon) {
  if (horizon === null) return true
  if (!isObject(horizon) || typeof horizon.name !== 'string') return false
  const { points } = horizon
  if (!Array.isArray(points) || !points.length) return false
  // Tree heights are interpolated between neighbors, so the points must be in compass order.
  let last = 0
  return points.every((point) => {
    if (!isObject(point)) return false
    const { az, alt } = point
    if (typeof az !== 'number' || typeof alt !== 'number') return false
    if (!(az >= last && az < 360 && Math.abs(alt) <= 90)) return false
    last = az
    return true
  })
}

/**
 * @param {unknown} horizons
 * @param {unknown} chosen
 */
function isMaskList(horizons, chosen) {
  if (!Array.isArray(horizons)) return false
  const ids = new Set()
  for (const mask of horizons) {
    if (!isObject(mask) || !isHorizon(mask)) return false
    const { id, name } = mask
    if (typeof id !== 'string' || !id || ids.has(id)) return false
    if (typeof name !== 'string' || !name.trim()) return false
    if ('compassNorth' in mask && typeof mask.compassNorth !== 'boolean') return false
    ids.add(id)
  }
  return chosen === null || ids.has(chosen)
}

/**
 * @param {unknown} list
 * @param {(value: unknown) => value is { id: string }} usable
 * @returns {boolean} whether every item can be used, each with an id of its own
 */
function isGearList(list, usable) {
  return Array.isArray(list) && list.every(usable) && new Set(list.map(({ id }) => id)).size === list.length
}

/**
 * @param {Settings} settings
 * @param {Date} now
 * @returns {string} the text of the backup file
 */
export function toBackup(settings, now) {
  return JSON.stringify({ app: APP, format: FORMAT, exported: now.toISOString(), settings })
}

/**
 * @param {string} text what a chosen file holds
 * @returns {ReadBackup} the settings in it, or why it can't be restored
 */
export function fromBackup(text) {
  const reject = (/** @type {string} */ error) => ({ settings: null, exported: null, error })
  /** @type {unknown} */
  let file
  try {
    file = JSON.parse(text)
  } catch {
    return reject(NOT_A_BACKUP)
  }
  if (!isObject(file) || file.app !== APP) return reject(NOT_A_BACKUP)
  const { format, exported, settings } = file
  if (typeof format !== 'number') return reject(DAMAGED)
  if (format > FORMAT) return reject(NEWER)
  if (typeof exported !== 'string' || Number.isNaN(Date.parse(exported))) return reject(DAMAGED)
  if (!isObject(settings)) return reject(DAMAGED)
  const { site = null, horizon = null, horizons = [], horizonId = null } = settings
  if (!isSite(site) || !isHorizon(horizon) || !isMaskList(horizons, horizonId)) return reject(DAMAGED)
  if ('subSec' in settings && !isSubSec(settings.subSec)) return reject(DAMAGED)
  const { angles = {}, goals = {}, guesses = [] } = settings
  if (!isObject(angles) || !Object.values(angles).every(isAngle)) return reject(DAMAGED)
  if (!isObject(goals) || !Object.values(goals).every(isGoal)) return reject(DAMAGED)
  if (!isGuesses(guesses)) return reject(DAMAGED)
  if ('cloudForecast' in settings && typeof settings.cloudForecast !== 'boolean') return reject(DAMAGED)
  // There is always a scope, but the wheel can be empty. An older app keeps both lists as it found
  // them, so the format stays.
  const { rigs, filters } = settings
  if ('rigs' in settings && !(isGearList(rigs, isStoredRig) && /** @type {unknown[]} */ (rigs).length)) return reject(DAMAGED)
  if ('filters' in settings && !isGearList(filters, isStoredFilter)) return reject(DAMAGED)
  return { settings: toSettings(settings), exported, error: null }
}

/**
 * @param {Date} now
 * @returns {string} dated by this device's calendar. Git ignores the ending (D-40).
 */
export function backupFileName(now) {
  const two = (/** @type {number} */ n) => String(n).padStart(2, '0')
  const day = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`
  return `zenithqueue-${day}.zenithqueue.json`
}

/**
 * @param {Settings} settings
 * @returns {boolean} whether anything has been saved that a backup would keep
 */
export function hasSettings(settings) {
  return Object.values(settings).some((value) => (Array.isArray(value) ? value.length > 0 : value !== null))
}

/**
 * @param {Store} store
 * @returns {BackupRecord | null} null when this device has no record of a backup
 */
export function loadBackupRecord(store) {
  try {
    /** @type {unknown} */
    const saved = JSON.parse(store.getItem(RECORD_KEY) ?? 'null')
    if (!isObject(saved)) return null
    const { exported, settings } = saved
    return typeof exported === 'string' && typeof settings === 'string' ? { exported, settings } : null
  } catch {
    return null
  }
}

/**
 * Remember a backup. This is kept beside the settings, so it never goes in the file.
 * @param {Store} store
 * @param {Settings} settings what the backup holds
 * @param {string} exported when it was made
 * @returns {BackupRecord}
 */
export function saveBackupRecord(store, settings, exported) {
  const record = { exported, settings: JSON.stringify(settings) }
  store.setItem(RECORD_KEY, JSON.stringify(record))
  return record
}

/**
 * @param {BackupRecord | null} record
 * @param {Settings} settings
 * @returns {boolean} whether the last backup holds these settings
 */
export function isBackedUp(record, settings) {
  if (!record) return false
  try {
    // Both sides are upgraded, so a change of shape alone doesn't ask for a new backup.
    const shape = (/** @type {unknown} */ value) => JSON.stringify(toSettings(value))
    return shape(JSON.parse(record.settings)) === shape(settings)
  } catch {
    return false
  }
}
