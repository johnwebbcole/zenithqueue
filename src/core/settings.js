/** @typedef {{ name: string, points: import('./horizon.js').HorizonPoint[] }} NamedHorizon */
/** @typedef {{ site: import('./sky.js').Site | null, horizon: NamedHorizon | null }} Settings */
/** @typedef {Pick<Storage, 'getItem' | 'setItem'>} Store */

const KEY = 'zenithqueue.settings'

/**
 * Bring stored or imported data to the shape the app uses. Saved settings and backup files both
 * pass through here, so an upgrade of old data written here reaches both.
 * @param {unknown} value
 * @returns {Settings} empty settings when it isn't an object
 */
export function toSettings(value) {
  const saved = /** @type {Partial<Settings>} */ (typeof value === 'object' && value ? value : {})
  // Fields this version doesn't know are kept, so restoring a backup loses nothing.
  return { ...saved, site: saved.site ?? null, horizon: saved.horizon ?? null }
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
