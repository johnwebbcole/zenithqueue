/** @typedef {import('./horizon.js').HorizonPoint} HorizonPoint */
/** @typedef {{ id: string, name: string, points: HorizonPoint[] }} Mask a named tree line */
/** @typedef {{ site: import('./sky.js').Site | null, horizons: Mask[], horizonId: string | null }} Settings */
/** @typedef {Pick<Storage, 'getItem' | 'setItem'>} Store */

const KEY = 'zenithqueue.settings'
const UNNAMED = 'Tree line'

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
const isObject = (value) => typeof value === 'object' && value !== null

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown> & { points: HorizonPoint[] }} whether it holds a tree line
 */
const hasTreeLine = (value) => isObject(value) && Array.isArray(value.points) && value.points.length > 0

/** @param {Record<string, unknown>} mask */
const nameOf = (mask) => (typeof mask.name === 'string' && mask.name.trim() ? mask.name : UNNAMED)

/** @param {string} name */
const fold = (name) => name.trim().toLowerCase()

/**
 * @param {Set<string>} taken
 * @returns {string} an id no mask has, the same every time so an upgrade always reads alike
 */
function freeId(taken) {
  let n = 1
  while (taken.has(`mask-${n}`)) n++
  return `mask-${n}`
}

/**
 * @param {Settings} settings
 * @param {string} name
 * @returns {Mask | null} the mask of that name, ignoring case and outer spaces
 */
export function findMask(settings, name) {
  return settings.horizons.find((mask) => fold(mask.name) === fold(name)) ?? null
}

/**
 * @param {Settings} settings
 * @returns {Mask | null} the tree line to plan with, or null when there is none
 */
export function maskInUse(settings) {
  return settings.horizons.find((mask) => mask.id === settings.horizonId) ?? null
}

/**
 * @param {Settings} settings
 * @param {string} name
 * @returns {string} the name itself, or numbered so that no mask has it
 */
export function unusedName(settings, name) {
  let candidate = name
  for (let n = 2; findMask(settings, candidate); n++) candidate = `${name} ${n}`
  return candidate
}

/**
 * @param {Settings} settings
 * @param {string} name
 * @param {HorizonPoint[]} points
 * @returns {Settings} with the new mask added and in use
 */
export function addMask(settings, name, points) {
  const id = freeId(new Set(settings.horizons.map((mask) => mask.id)))
  return { ...settings, horizons: [...settings.horizons, { id, name, points }], horizonId: id }
}

/**
 * @param {Settings} settings
 * @param {string} id
 * @param {HorizonPoint[]} points
 * @returns {Settings} with that mask's tree line replaced, and the mask in use
 */
export function replaceMask(settings, id, points) {
  const horizons = settings.horizons.map((mask) => (mask.id === id ? { ...mask, points } : mask))
  return { ...settings, horizons, horizonId: id }
}

/**
 * @param {Settings} settings
 * @param {string} id
 * @param {string} name
 * @returns {Settings}
 * @throws {Error} when the name is blank or another mask has it
 */
export function renameMask(settings, id, name) {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('Give the mask a name.')
  const other = findMask(settings, trimmed)
  if (other && other.id !== id) throw new Error('Another mask has that name.')
  return { ...settings, horizons: settings.horizons.map((m) => (m.id === id ? { ...m, name: trimmed } : m)) }
}

/**
 * @param {Settings} settings
 * @param {string} id
 * @returns {Settings} without that mask, with its neighbor in use if it was the one in use
 */
export function removeMask(settings, id) {
  const index = settings.horizons.findIndex((mask) => mask.id === id)
  const horizons = settings.horizons.filter((mask) => mask.id !== id)
  if (settings.horizonId !== id) return { ...settings, horizons }
  const next = horizons[Math.min(index, horizons.length - 1)]
  return { ...settings, horizons, horizonId: next?.id ?? null }
}

/**
 * @param {unknown} saved
 * @returns {Mask[]} the usable masks, each with an id of its own and a name
 */
function toMasks(saved) {
  const usable = Array.isArray(saved) ? saved.filter(hasTreeLine) : []
  const taken = new Set(usable.flatMap(({ id }) => (typeof id === 'string' && id ? [id] : [])))
  const used = new Set()
  return usable.map((mask) => {
    let { id } = mask
    if (typeof id !== 'string' || !id || used.has(id)) {
      id = freeId(taken)
      taken.add(/** @type {string} */ (id))
    }
    used.add(id)
    return { ...mask, id: /** @type {string} */ (id), name: nameOf(mask) }
  })
}

/**
 * Bring stored or imported data to the shape the app uses. Saved settings and backup files both
 * pass through here, so an upgrade of old data written here reaches both.
 * @param {unknown} value
 * @returns {Settings} empty settings when it isn't an object
 */
export function toSettings(value) {
  const saved = /** @type {Record<string, unknown>} */ (isObject(value) ? value : {})
  // Fields this version doesn't know are kept, so restoring a backup loses nothing.
  const { site, horizon, horizons, horizonId, ...rest } = saved
  const masks = toMasks(horizons)
  const chosen = masks.find((mask) => mask.id === horizonId) ?? masks[0]
  /** @type {Settings} */
  const settings = {
    ...rest,
    site: /** @type {Settings['site']} */ (site ?? null),
    horizons: masks,
    horizonId: chosen?.id ?? null,
  }
  // Older versions kept one tree line as `horizon`. One that opened newer data may have saved it
  // beside the list, so it is added to the list, and used, without dropping any other.
  if (!hasTreeLine(horizon)) return settings
  const name = nameOf(horizon)
  const same = masks.find(
    (mask) => fold(mask.name) === fold(name) && JSON.stringify(mask.points) === JSON.stringify(horizon.points),
  )
  if (same) return { ...settings, horizonId: same.id }
  return addMask(settings, unusedName(settings, name), horizon.points)
}

/**
 * @param {Store} store
 * @returns {Settings} empty settings when nothing usable is saved
 */
export function loadSettings(store) {
  try {
    return toSettings(JSON.parse(store.getItem(KEY) ?? 'null'))
  } catch {
    return toSettings(null)
  }
}

/**
 * @param {Store} store
 * @param {Settings} settings
 * @returns {void}
 */
export function saveSettings(store, settings) {
  store.setItem(KEY, JSON.stringify(settings))
}
