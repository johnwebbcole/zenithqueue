/**
 * A file of scopes and filters alone, to share or bring back gear without touching the site or tree
 * lines. The whole settings travel in a backup instead (D-36).
 */
import { isGearList, isStoredFilter, isStoredRig } from './gear.js'

/** @typedef {import('./settings.js').Gear} Gear */
/** @typedef {{ gear: Gear, error: null } | { gear: null, error: string }} ReadGear */

/** What a gear file and a backup each call themselves, so that neither is taken for the other. */
export const GEAR_APP = 'zenithqueue-gear'
export const BACKUP_APP = 'zenithqueue'
const FORMAT = 1

/** Git ignores this name, so a person's own file in the project folder isn't committed by accident. */
export const GEAR_FILE_NAME = 'zenithqueue-gear.json'

const NOT_GEAR = 'This isn’t a ZenithQueue gear file.'
const IS_BACKUP = 'This is a full backup, which holds a site and tree lines too. Restore it under Backup.'
const NEWER = 'This gear file was made by a newer version of ZenithQueue. Update the app, then load it.'
const DAMAGED = 'This gear file is damaged.'
const NOTHING = 'This gear file holds no scopes or filters.'

/**
 * @param {Gear} gear  the settings can be given whole. Only their gear is written (D-48).
 * @returns {string} the text of the gear file, laid out to be read by a person too
 */
export function toGearFile({ rigs, filters }) {
  return `${JSON.stringify({ app: GEAR_APP, format: FORMAT, rigs, filters }, null, 2)}\n`
}

/**
 * @param {unknown[]} list
 * @param {(value: unknown) => value is { id: string }} usable
 * @param {string} kind  what one of them is called
 * @returns {string | null} what is wrong with the list, or null
 */
function wrongWith(list, usable, kind) {
  const bad = list.findIndex((item) => !usable(item))
  if (bad >= 0) {
    const name = /** @type {{ name?: unknown } | null} */ (list[bad])?.name
    return `Its ${kind} ${typeof name === 'string' && name.trim() ? `“${name}”` : bad + 1} can’t be used.`
  }
  if (isGearList(list, usable)) return null
  const ids = list.filter(usable).map(({ id }) => id)
  return `Two of its ${kind}s have the id “${ids.find((id, i) => ids.indexOf(id) !== i)}”.`
}

/**
 * @param {string} text what a chosen file holds
 * @returns {ReadGear} the scopes and filters in it, or why they can't be loaded
 */
export function fromGearFile(text) {
  const reject = (/** @type {string} */ error) => ({ gear: null, error })
  /** @type {any} */
  let file
  try {
    file = JSON.parse(text)
  } catch {
    return reject(NOT_GEAR)
  }
  if (file?.app === BACKUP_APP) return reject(IS_BACKUP)
  if (file?.app !== GEAR_APP) return reject(NOT_GEAR)
  /** @type {{ format: unknown, rigs: unknown, filters: unknown }} */
  const { format, rigs, filters } = file
  if (typeof format !== 'number') return reject(DAMAGED)
  if (format > FORMAT) return reject(NEWER)
  if (!Array.isArray(rigs) || !Array.isArray(filters)) return reject(DAMAGED)
  const wrong = wrongWith(rigs, isStoredRig, 'scope') ?? wrongWith(filters, isStoredFilter, 'filter')
  if (wrong) return reject(wrong)
  if (!rigs.length && !filters.length) return reject(NOTHING)
  return { gear: { rigs, filters }, error: null }
}
