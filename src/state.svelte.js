import { loadBackupRecord, saveBackupRecord } from './core/backup.js'
import { parseHzn } from './core/horizon.js'
import {
  addMask,
  choiceFor,
  gearOf,
  guessesOf,
  loadChoices,
  loadSettings,
  saveChoices,
  saveSettings,
  withAngle,
  withChoice,
  withGoal,
  withGuess,
} from './core/settings.js'
import { NO_FILTERS } from './core/gallery.js'
import { allowancesFrom, measureOverhead } from './core/overhead.js'
import { loadProgress, progressByTarget, saveProgress } from './core/progress.js'

/** The site and tree lines, saved on this device whenever they change. */
export const settings = $state(loadSettings(localStorage))

/**
 * The scope and evening being looked at, kept while moving between screens. A null date means
 * tonight, and a null scope the one chosen for that night. Not saved: a reload starts from these.
 * @type {{ rigId: string | null, date: string | null }}
 */
export const plan = $state({ rigId: null, date: null })

/**
 * What the gallery of targets is narrowed by. Kept for the visit, like the date.
 * @type {{ chosen: import('./core/gallery.js').GalleryFilters }}
 */
export const gallery = $state({ chosen: NO_FILTERS })

/**
 * The last Hit the trees: on which target, when and where it was, and the tree line before and after, for undo. Kept for the
 * visit, so it is still there after a look at another screen.
 * @type {{ last: { targetId: string, at: Date, maskId: string, az: number, alt: number, raised: boolean,
 *   before: import('./core/horizon.js').HorizonPoint[], after: import('./core/horizon.js').HorizonPoint[] } | null }}
 */
export const correction = $state({ last: null })

/** The scope chosen and the seeing marked for each night lately, saved on this device. */
export const nights = $state({ choices: loadChoices(localStorage) })

/**
 * @param {string} date  the evening's
 * @param {Partial<import('./core/settings.js').Choice>} changes
 * @returns {void}
 */
export function choose(date, changes) {
  nights.choices = withChoice(nights.choices, date, changes)
  saveChoices(localStorage, $state.snapshot(nights.choices))
  // Every screen follows a newly chosen scope.
  if ('rigId' in changes) plan.rigId = null
}

// A plain copy, made again only when the gear changes. The calculations read a scope many
// thousands of times, and reading through the reactive settings would slow every screen.
const gearNow = $derived(gearOf($state.snapshot({ rigs: settings.rigs, filters: settings.filters })))

/** @returns {{ rigs: import('./core/gear.js').Rig[], filters: import('./core/gear.js').Filter[] }} the scopes and wheel to plan with */
export const gear = () => gearNow

/**
 * @param {import('./core/settings.js').Settings} next  whose scopes and filters to keep
 * @returns {void}
 */
export function setGear({ rigs, filters }) {
  if (rigs) settings.rigs = rigs
  else delete settings.rigs
  if (filters) settings.filters = filters
  else delete settings.filters
}

/**
 * @param {string} date  the evening's
 * @returns {import('./core/gear.js').Rig | undefined} the scope being looked at, else the one chosen
 *   for that night, else the first
 */
export function rigFor(date) {
  const id = plan.rigId ?? choiceFor(nights.choices, date).rigId
  return gearNow.rigs.find((rig) => rig.id === id) ?? gearNow.rigs[0]
}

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
 * @param {string} rigId
 * @param {string} targetId
 * @param {number | null} angle  the camera angle to keep, or null to forget it
 * @returns {void}
 */
export function setAngle(rigId, targetId, angle) {
  const { angles } = withAngle($state.snapshot(settings), rigId, targetId, angle)
  if (angles) settings.angles = angles
  else delete settings.angles
}

/**
 * @param {string} targetId
 * @param {number | null} hours  the hours wanted on it, or null for no goal
 * @returns {void}
 */
export function setGoal(targetId, hours) {
  const { goals } = withGoal($state.snapshot(settings), targetId, hours)
  if (goals) settings.goals = goals
  else delete settings.goals
}

/** The hours last imported on this device, or null. */
export const collected = $state({ imported: loadProgress(localStorage) })

/**
 * Replace the hours with those from a newly imported file.
 * @param {import('./core/progress.js').Imported} imported
 * @returns {void}
 */
export function importProgress(imported) {
  saveProgress(localStorage, imported)
  collected.imported = imported
}

/** @returns {Record<string, import('./core/score.js').Progress>} hours and goals, by target id */
export function progress() {
  return progressByTarget(collected.imported, settings.goals)
}

const measuredTimes = $derived(measureOverhead(collected.imported?.nights ?? []))

/** @returns {import('./core/overhead.js').MeasuredOverhead} how long things took on the imported nights */
export const measured = () => measuredTimes

/** @returns {import('./core/overhead.js').Allowances} what the frame counts allow for: measured times or guesses */
export const allowances = () => allowancesFrom(measuredTimes, guessesOf(settings))

/**
 * @param {import('./core/overhead.js').Timing} timing
 * @param {boolean} guess  whether to use the guess, though there is a measured time
 * @returns {void}
 */
export function setGuess(timing, guess) {
  const { guesses } = withGuess($state.snapshot(settings), timing, guess)
  if (guesses) settings.guesses = guesses
  else delete settings.guesses
}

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
