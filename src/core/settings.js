/** @typedef {{ name: string, points: import('./horizon.js').HorizonPoint[] }} NamedHorizon */
/** @typedef {{ site: import('./sky.js').Site | null, horizon: NamedHorizon | null }} Settings */
/** @typedef {Pick<Storage, 'getItem' | 'setItem'>} Store */

const KEY = 'zenithqueue.settings'

/**
 * @param {Store} store
 * @returns {Settings} empty settings when nothing usable is saved
 */
export function loadSettings(store) {
  try {
    /** @type {Partial<Settings> | null} */
    const saved = JSON.parse(store.getItem(KEY) ?? 'null')
    return { site: saved?.site ?? null, horizon: saved?.horizon ?? null }
  } catch {
    return { site: null, horizon: null }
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
