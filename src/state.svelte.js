import { parseHzn } from './core/horizon.js'
import { loadSettings, saveSettings } from './core/settings.js'
import { RIGS } from './data/gear.js'

/** The site and tree line, saved on this device whenever they change. */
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
