import { untrack } from 'svelte'
import { loadBackupRecord, saveBackupRecord } from './core/backup.js'
import { parseHzn } from './core/horizon.js'
import {
  addMask,
  choiceFor,
  gearOf,
  guessesOf,
  hasGear,
  loadChoices,
  loadSettings,
  saveChoices,
  saveSettings,
  withAngle,
  withChoice,
  withCloudForecast,
  withExampleGear,
  withGoal,
  withGuess,
  withSeeingForecast,
} from './core/settings.js'
import { cloudsFor, inReach, isSamePlace, nightDrop, placeOf, skyOver, withSeeing } from './core/forecast.js'
import { seeingOver } from './core/geomet.js'
import { skyFrom, sourcesFor } from './core/skySources.js'
import { NO_FILTERS } from './core/gallery.js'
import { FIRST_NIGHTS, eveningsOf, movedRun, nightsFrom } from './core/nights.js'
import { lastReplan, loadChanges } from './core/nextUp.js'
import { writtenView } from './core/route.js'
import { nightOf } from './core/sky.js'
import { addDays, isDate, tonightAt } from './core/tonight.js'
import { allowancesFrom, measureOverhead } from './core/overhead.js'
import { loadProgress, progressByTarget, saveProgress } from './core/progress.js'
import { AstrosphericForecast } from './astrospheric.svelte.js'
import { CloudForecast } from './forecast.svelte.js'
import { SeeingForecast } from './seeing.svelte.js'

/** The site, tree lines and gear, saved on this device whenever they change. */
export const settings = $state(loadSettings(localStorage))

/**
 * The scope and evening being looked at, kept while moving between screens. A null date means
 * tonight, and a null scope the one chosen for that night. Not saved: the address holds them.
 * @type {import('./core/route.js').View}
 */
export const plan = $state({ rigId: null, date: null })

/** The time, moved on by the app so that "tonight" turns over at sunrise while it is open. */
export const clock = $state({ now: new Date() })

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
  settings.rigs = rigs
  settings.filters = filters
}

/**
 * @param {string} date  the evening's
 * @returns {import('./core/gear.js').Rig | undefined} the scope being looked at, else the one chosen
 *   for that night, else the first
 */
export function rigFor(date) {
  // The scope looked at may have been deleted since.
  return gearNow.rigs.find((rig) => rig.id === plan.rigId) ?? ownRig(date)
}

/** @returns {import('./core/gear.js').Rig | undefined} the one chosen for that night, else the first */
function ownRig(/** @type {string} */ date) {
  const { rigId } = choiceFor(nights.choices, date)
  return gearNow.rigs.find((rig) => rig.id === rigId) ?? gearNow.rigs[0]
}

const tonightNow = $derived(settings.site ? tonightAt(clock.now, settings.site) : '')

/** @returns {string} the evening's date of tonight at the site, or '' with no site */
export const tonight = () => tonightNow

/**
 * @returns {string} the evening being looked at, the first when there are several. '' with no site, or
 *   an emptied date field.
 */
export const shownDate = () => plan.date ?? tonightNow

const forecast = new CloudForecast({ store: localStorage })
const seeing = new SeeingForecast({ store: localStorage })
const own = new AstrosphericForecast({ store: localStorage })

/** Where to ask about, already rounded, or null while the forecast is off (D-49). */
const forecastPlace = $derived(settings.cloudForecast && settings.site ? placeOf(settings.site) : null)
/** Where to ask Canada's weather service about: nowhere until that is agreed to as well (D-49). */
const seeingPlace = $derived(settings.seeingForecast === true ? forecastPlace : null)
const heldSeeing = $derived(seeingPlace && isSamePlace(seeing.saved, seeingPlace) ? seeing.saved : null)
/** Where to ask Astrospheric about: nowhere without the person's own key for it (D-49). */
const ownPlace = $derived(own.hasKey ? forecastPlace : null)
const heldOwn = $derived(ownPlace && isSamePlace(own.saved, ownPlace) ? own.saved : null)
/** The night on a chart with rows under it, or null with none on screen. @type {import('./core/sky.js').Night | null} */
let charted = $state.raw(null)
/** What the free services must give the chart. With no key, all of it. */
const needs = $derived.by(() => {
  if (!ownPlace) return { haze: true, seeing: true }
  if (!charted) return { haze: false, seeing: false }
  return sourcesFor(charted, { held: heldOwn, failure: own.failure }, +clock.now).needs
})
/** The nights of the run being looked at, or none for a single night, such as a run that is over. */
const runDates = $derived.by(() => {
  const dates = plan.nights ? nightsFrom(plan.date ?? tonightNow, plan.nights.last) : []
  return dates.length > 1 ? dates : []
})
/** The nights being looked at, the one shown when there is no run. */
const shownDates = $derived(runDates.length ? runDates : [plan.date ?? tonightNow])
const isReachable = (/** @type {string[]} */ dates) => inReach(dates, +clock.now)
// Known again when the site changes, before what was held for the old one is deleted.
const heldForecast = $derived(forecastPlace && isSamePlace(forecast.saved, forecastPlace) ? forecast.saved : null)
const clouds = $derived(
  forecastPlace && settings.site && (heldForecast || !isReachable(runDates))
    ? cloudsFor(heldForecast, runDates, $state.snapshot(settings.site))
    : {},
)

/**
 * Turn the cloud, haze and temperature forecast on or off. Off also deletes the one saved.
 * @param {boolean} on
 * @returns {void}
 */
export function setCloudForecast(on) {
  keepForecastChoice(withCloudForecast($state.snapshot(settings), on))
}

/**
 * Agree or refuse to send the position to Canada's weather service as well. No also deletes what came.
 * @param {boolean} agreed
 * @returns {void}
 */
export function setSeeingForecast(agreed) {
  keepForecastChoice(withSeeingForecast($state.snapshot(settings), agreed))
}

/**
 * Use the person's own Astrospheric key. It is kept apart from the settings, and agrees to nothing about
 * Canada's weather service.
 * @param {string} key
 * @returns {boolean} whether it was saved
 */
export function setAstrosphericKey(key) {
  const saved = own.setKey(key)
  // The same place and night as before, so nothing else would ask with a key that replaces another.
  if (saved) own.ask(ownPlace, charted)
  return saved
}

/** Delete the Astrospheric key and what it fetched. @returns {void} */
export function forgetAstrosphericKey() {
  own.forget()
}

/** @returns {boolean} whether an Astrospheric key is saved on this device */
export const hasAstrosphericKey = () => own.hasKey

function keepForecastChoice(/** @type {import('./core/settings.js').ForecastChoice} */ { cloudForecast, seeingForecast }) {
  if (cloudForecast) settings.cloudForecast = cloudForecast
  else delete settings.cloudForecast
  if (seeingForecast === undefined) delete settings.seeingForecast
  else settings.seeingForecast = seeingForecast
}

/**
 * Say which night a chart shows, so that its seeing is asked for, and that of no other.
 * @param {import('./core/sky.js').Night | null} night  null when the chart goes
 * @returns {void}
 */
export function chartNight(night) {
  charted = night
}

/**
 * Fetch a forecast if it is turned on, one could reach the nights being looked at, and the last is
 * over an hour old. Only a screen that uses it asks: one with a plan's temperature drop, or several nights.
 * @param {string[]} [dates]  each evening's, when not all those chosen
 * @returns {void}
 */
export function checkForecast(dates = shownDates) {
  // Looked at again as time passes, since what is in reach depends on the clock.
  const reachable = isReachable(dates)
  const { haze } = needs
  // Haze can turn out to be needed while the rest is on its way, so look again after that.
  if (ownPlace) void forecast.asking
  if (forecastPlace && reachable && document.visibilityState === 'visible') {
    untrack(() => forecast.ask(forecastPlace, false, { haze }))
  }
}

/**
 * Ask again after a failure, without waiting.
 * @param {string[]} [dates]  as for `checkForecast`
 * @returns {void}
 */
export function retryForecast(dates = shownDates) {
  if (own.failure && charted) own.ask(ownPlace, charted, true)
  if (seeing.failure && charted && needs.seeing) seeing.ask(seeingPlace, charted, true)
  if (forecast.failure && isReachable(dates)) forecast.ask(forecastPlace, true, { haze: needs.haze })
}

/**
 * @param {string[]} [dates]  as for `checkForecast`
 * @returns {import('./forecast.svelte.js').Shown} what to say of the forecast
 */
export const shownForecast = (dates = shownDates) => ({
  on: !!settings.cloudForecast,
  fetched: heldForecast?.fetched ?? null,
  reachable: isReachable(dates),
  asking: forecast.asking,
  failure: forecast.failure,
  seeing: {
    agreed: settings.seeingForecast,
    held: !!heldSeeing && Object.keys(heldSeeing.hours).length > 0,
    asking: seeing.asking,
    // Only beside a chart is it asked for, or missed.
    failure: charted && needs.seeing ? seeing.failure : null,
  },
  own: {
    saved: own.hasKey,
    failure: own.failure,
    say: own.say,
    asking: own.asking,
    used: !!heldOwn && Object.keys(heldOwn.hours).length > 0,
  },
  now: +clock.now,
  tz: settings.site?.tz ?? 'UTC',
})

/**
 * @param {import('./core/sky.js').Night} night
 * @returns {import('./core/forecast.js').SkyRows | null} its cloud, transparency and seeing, to show
 *   under a chart, or null with the forecast off or none held. Seeing is there once agreed to.
 */
export function skyFor(night) {
  const now = +clock.now
  const canada = seeingPlace && seeingOver(night, heldSeeing, { asking: seeing.asking || own.asking, failure: seeing.failure, now })
  if (ownPlace) {
    return skyFrom({ night, now, own: { held: heldOwn, failure: own.failure }, forecast: heldForecast, canada })
  }
  const sky = heldForecast && skyOver(heldForecast, night, now)
  return canada ? withSeeing(sky, canada.row, canada.fetched, now) : sky
}

/**
 * The one place a night's temperature drop is decided, so that every screen counts the same frames.
 * @param {string} date  the evening's
 * @returns {import('./core/forecast.js').Drop}
 */
export function dropOn(date) {
  const { rigId, dropC: typed } = choiceFor(nights.choices, date)
  const on = forecastPlace !== null
  // Only a forecast needs the night, or when it was replanned.
  const asked = on && typed === undefined
  const { replan } = lastReplan(asked && rigId ? loadChanges(localStorage, { date, rigId }) : [])
  return nightDrop({
    typed,
    on,
    forecast: heldForecast,
    night: asked && date && settings.site ? nightOf(date, $state.snapshot(settings.site)) : null,
    from: replan?.replanned,
    now: +clock.now,
  })
}

const evenings = $derived(eveningsOf(plan.date ?? tonightNow, plan.nights, clouds))

/** @returns {import('./core/nights.js').Evening[]} every night being looked at, one unless several are chosen */
export const shownEvenings = () => evenings

/** The first night before its field was emptied, to keep the length of a run while a date is retyped. */
let firstBefore = ''

/**
 * @param {string} date  the evening to look at
 * @returns {void}
 */
export function setDate(date) {
  // While a year is typed the field reports ones such as 0002, which the sky can't be worked out for.
  if (date && !isDate(date)) return
  const from = shownDate() || firstBefore
  if (!date) firstBefore = from
  else if (plan.nights && from) setRun(movedRun(plan.nights, { from, to: date }))
  // Picking tonight means tonight, which moves on at sunrise.
  plan.date = date === tonightNow ? null : date
}

/**
 * @param {string | null} last  the last night of a run, or null for one night
 * @returns {void}
 */
export function setLastNight(last) {
  setRun(last === null ? null : { last, ticks: plan.nights?.ticks ?? {} })
}

function setRun(/** @type {import('./core/nights.js').NightRun | null | undefined} */ run) {
  if (run) plan.nights = run
  else delete plan.nights
}

/** Look at a run of nights from the one shown. @returns {void} */
export function startNights() {
  setLastNight(addDays(shownDate(), FIRST_NIGHTS - 1))
}

/**
 * Set a night by hand. It is kept as set by hand even when that is what it was.
 * @param {string} date
 * @param {boolean} ticked  whether it is expected to be clear
 * @returns {void}
 */
export function tickNight(date, ticked) {
  if (plan.nights) plan.nights.ticks[date] = ticked
}

/**
 * Look through a scope without choosing it for the night (D-3).
 * @param {string} rigId
 * @returns {void}
 */
export function lookAt(rigId) {
  plan.rigId = rigId === ownRig(shownDate())?.id ? null : rigId
}

/** @returns {string[]} the scopes an address may name */
export const rigIds = () => gearNow.rigs.map(({ id }) => id)

/** @returns {import('./core/route.js').View} what the address should say is being looked at */
export function viewToWrite() {
  return writtenView(plan, { tonight: tonightNow, ownRigId: ownRig(shownDate())?.id, rigIds: rigIds() })
}

/**
 * Look at what an address names.
 * @param {import('./core/route.js').View} view
 * @returns {void}
 */
export function show({ date, rigId, nights }) {
  plan.date = date === tonightNow ? null : date
  plan.rigId = rigId
  setRun(nights)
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
  // Turned off, or with the site moved, what was saved goes, whichever screen or backup did it.
  $effect(() => {
    const place = forecastPlace
    untrack(() => forecast.keepFor(place))
  })
  $effect(() => {
    const place = seeingPlace
    untrack(() => seeing.keepFor(place))
  })
  $effect(() => {
    const place = ownPlace
    untrack(() => own.keepFor(place))
  })
  // Looked at again as time passes, as for `checkForecast`.
  $effect(() => {
    const [place, night] = [ownPlace, charted]
    void clock.now
    if (place && night && document.visibilityState === 'visible') untrack(() => own.ask(place, night))
  })
  $effect(() => {
    const [place, night, needed] = [seeingPlace, charted, needs.seeing]
    void clock.now
    if (!needed) untrack(() => seeing.pause())
    else if (place && night && document.visibilityState === 'visible') untrack(() => seeing.ask(place, night))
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
 * On a development machine, start from the example gear and the git-ignored files in private/.
 * Production builds never call this, so personal data can't ship.
 * @returns {Promise<void>}
 */
export async function loadDevDefaults() {
  if (!hasGear(settings)) setGear(withExampleGear($state.snapshot(settings)))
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
