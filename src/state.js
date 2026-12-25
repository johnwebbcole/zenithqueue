import { reactive, watch } from 'vue'
import { parseHzn } from './core/horizon.js'
import { loadSettings, saveSettings } from './core/settings.js'

/** The site and tree line, saved on this device whenever they change. */
export const settings = reactive(loadSettings(localStorage))

watch(settings, (value) => saveSettings(localStorage, value))

/**
 * On a development machine, start from the git-ignored files in private/.
 * Production builds never call this, so personal data can't ship.
 * @returns {Promise<void>}
 */
export async function loadDevDefaults() {
  if (settings.site && settings.horizon) return
  try {
    /** @type {{ site: import('./core/sky.js').Site, horizonFile: string }} */
    const setup = await (await fetch('/private/setup.json')).json()
    settings.site ??= setup.site
    const hzn = await (await fetch(encodeURI(setup.horizonFile))).text()
    settings.horizon ??= { name: setup.site.name, points: parseHzn(hzn) }
  } catch {
    // No private setup on this machine: the user imports a mask instead.
  }
}
