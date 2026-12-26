import { loadBackupRecord, saveBackupRecord } from './core/backup.js'
import { parseHzn } from './core/horizon.js'
import { addMask, loadSettings, saveSettings } from './core/settings.js'
import { RIGS } from './data/gear.js'

/** The site and tree lines, saved on this device whenever they change. */
export const settings = $state(loadSettings(localStorage))

/**
 * The scope and evening being planned, kept while moving between screens. A null date means
 * tonight. Not saved: a reload starts again from the first scope and tonight.
 * @type {{ rigId: string | undefined, date: string | null }}
 */
export const plan = $state({ rigId: RIGS[0]?.id, date: null })

// An effect also runs once at the start. Skip that run, so opening the app never overwrites
// saved settings it couldn't read.
let started = false
$effect.root(() => {
  $effect(() => {
    const current = $state.snapshot(settings)
    if (started) saveSettings(localStorage, current)
    started = true
  })
})

/** The last backup made or restored on this device, or null. */
export const backup = $state({ record: loadBackupRecord(localStorage) })

/**
 * Note what the last backup holds.
 * @param {string} exported when the file was made
 * @param {import('./core/settings.js').Settings} [held] the settings in it, the present ones if left out
 * @returns {void}
 */
export function recordBackup(exported, held = $state.snapshot(settings)) {
  backup.record = saveBackupRecord(localStorage, held, exported)
}

/**
 * Replace every setting with those from a backup file.
 * @param {import('./core/settings.js').Settings} restored
 * @param {string} exported when the file was made
 * @returns {void}
 */
export function restoreSettings(restored, exported) {
  for (const key of Object.keys(settings)) {
    if (!(key in restored)) Reflect.deleteProperty(settings, key)
  }
  Object.assign(settings, restored)
  recordBackup(exported)
}

/**
 * On a development machine, start from the git-ignored files in private/.
 * Production builds never call this, so personal data can't ship.
 * @returns {Promise<void>}
 */
export async function loadDevDefaults() {
  if (settings.site && settings.horizons.length) return
  try {
    /** @type {{ site: import('./core/sky.js').Site, horizonFile: string }} */
    const setup = await (await fetch('/private/setup.json')).json()
    settings.site ??= setup.site
    const hzn = await (await fetch(encodeURI(setup.horizonFile))).text()
    const points = parseHzn(hzn)
    if (!settings.horizons.length) Object.assign(settings, addMask(settings, setup.site.name, points))
  } catch {
    // No private setup on this machine: the user imports a mask instead.
  }
}
