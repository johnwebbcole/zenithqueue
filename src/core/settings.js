import { FILTERS, RIGS } from '../data/gear.js'
import { isStoredFilter, isStoredRig } from './gear.js'
import { DEFAULT_SEEING, SEEING } from './suggest.js'

/** @typedef {import('./horizon.js').HorizonPoint} HorizonPoint */
/**
 * A named tree line.
 * @typedef {object} Mask
 * @property {string} id
 * @property {string} name
 * @property {HorizonPoint[]} points
 * @property {true} [compassNorth]  there only on a trace whose north is the compass's own (D-46)
 */
/**
 * @typedef {object} Settings
 * @property {import('./gear.js').StoredRig[]} rigs  your scopes, none until some are set up (D-4)
 * @property {Filter[]} filters  your filter wheel, in slot order
 * @property {import('./sky.js').Site | null} site
 * @property {Mask[]} horizons
 * @property {string | null} horizonId
 * @property {number} [subSec]  seconds of one exposure, once one has been entered
 * @property {Record<string, number>} [angles]  the camera angle chosen, in degrees, under "rig:target"
 * @property {Record<string, number>} [goals]  the hours wanted on a target, by its id
 * @property {string[]} [guesses]  the timings to leave at their guess, though measured (D-31)
 * @property {boolean} [cloudForecast]  there only once the cloud forecast is turned on (D-49)
 * @property {boolean} [seeingForecast]  whether the position may go to Canada's weather service too,
 *   for seeing. Missing until the person has been asked, and true only with the cloud forecast on.
 */
/** @typedef {Pick<Settings, 'rigs' | 'filters'>} Gear */
/** @typedef {import('./gear.js').Filter} Filter */
/** @typedef {import('./gear.js').Rig} Rig */
/** @typedef {Pick<Storage, 'getItem' | 'setItem'>} Store */
/** @typedef {import('./suggest.js').Seeing} Seeing */
/**
 * The scope picked for a night, its seeing, and the drop in temperature expected, in °C.
 * @typedef {{ rigId: string | null, seeing: Seeing, dropC?: number }} Choice
 */
/** @typedef {Choice & { date: string }} DatedChoice  `date` is the evening's, YYYY-MM-DD */

const KEY = 'zenithqueue.settings'
const UNNAMED = 'Tree line'
// A night's choice expires with the night, so it is kept apart from the settings: it goes in no
// backup, and making it doesn't ask for one.
const NIGHTS_KEY = 'zenithqueue.nights'
// Whether an agent may use the app is agreed to on each device (D-49). Kept beside the settings, it
// goes in no backup, and restoring one can neither turn it on nor off.
const AGENT_KEY = 'zenithqueue.agent'
/** Enough for the drop of every night in a run of 14, without losing tonight's choice. */
const NIGHTS_KEPT = 30
const DEFAULT_SUB_SEC = 300
const MAX_SUB_SEC = 3600
export const MAX_DROP_C = 50
const MAX_GOAL_HOURS = 1000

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

/**
 * @param {unknown} value
 * @returns {value is number} whether it can be the seconds of one exposure
 */
export const isSubSec = (value) => typeof value === 'number' && value >= 1 && value <= MAX_SUB_SEC

/**
 * @param {unknown} value
 * @returns {value is number} whether it can be a night's drop in temperature, in °C
 */
export const isDropC = (value) => typeof value === 'number' && value >= 0 && value <= MAX_DROP_C

/**
 * @param {unknown} value
 * @returns {value is number} whether it can be a camera angle, from 0 up to 180
 */
export const isAngle = (value) => typeof value === 'number' && value >= 0 && value < 180

/**
 * @param {Settings} settings
 * @param {string} rigId
 * @param {string} targetId
 * @returns {number | undefined} the camera angle chosen for that scope and target
 */
export function angleOf(settings, rigId, targetId) {
  const angle = settings.angles?.[`${rigId}:${targetId}`]
  return isAngle(angle) ? angle : undefined
}

/**
 * @param {Settings} settings
 * @param {string} rigId
 * @param {string} targetId
 * @param {number | null} angle  null to forget the choice
 * @returns {Settings}
 */
export function withAngle(settings, rigId, targetId, angle) {
  const { angles: before, ...rest } = settings
  const angles = { ...before }
  if (angle === null) delete angles[`${rigId}:${targetId}`]
  else angles[`${rigId}:${targetId}`] = angle
  return Object.keys(angles).length ? { ...rest, angles } : rest
}

/**
 * @param {unknown} value
 * @returns {value is number} whether it can be the hours wanted on a target
 */
export const isGoal = (value) => typeof value === 'number' && value > 0 && value <= MAX_GOAL_HOURS

/**
 * @param {Settings} settings
 * @param {string} targetId
 * @param {number | null} hours  null, or anything that can't be a goal, to have none
 * @returns {Settings}
 */
export function withGoal(settings, targetId, hours) {
  const { goals: before, ...rest } = settings
  const goals = { ...before }
  if (isGoal(hours)) goals[targetId] = hours
  else delete goals[targetId]
  return Object.keys(goals).length ? { ...rest, goals } : rest
}

/**
 * @param {unknown} value
 * @returns {value is string[]} whether it can be the timings left at their guess
 */
export const isGuesses = (value) => Array.isArray(value) && value.every((timing) => typeof timing === 'string')

/**
 * @param {Settings} settings
 * @returns {string[]} the timings to leave at their guess
 */
export const guessesOf = (settings) => (isGuesses(settings.guesses) ? settings.guesses : [])

/**
 * @param {Settings} settings
 * @param {import('./overhead.js').Timing} timing
 * @param {boolean} guess  whether to use the guess, though there is a measured time
 * @returns {Settings}
 */
export function withGuess(settings, timing, guess) {
  const { guesses: _, ...rest } = settings
  const guesses = guessesOf(settings).filter((other) => other !== timing)
  if (guess) guesses.push(timing)
  return guesses.length ? { ...rest, guesses } : rest
}

/** @typedef {Pick<Settings, 'cloudForecast' | 'seeingForecast'>} ForecastChoice  what has been agreed to (D-49) */

/**
 * @param {Settings} settings
 * @param {ForecastChoice} choice
 * @returns {Settings}
 */
function withForecasts({ cloudForecast: _, seeingForecast: __, ...rest }, { cloudForecast, seeingForecast }) {
  return {
    ...rest,
    ...(cloudForecast && { cloudForecast }),
    // A no is remembered with the forecast off. A yes isn't, since the choice names both services again.
    ...((seeingForecast === false || (seeingForecast && cloudForecast)) && { seeingForecast }),
  }
}

/**
 * @param {Settings} settings
 * @param {boolean} on  whether to use a cloud forecast. The choice names Canada's weather service as
 *   well, unless the person has said no to that.
 * @returns {Settings}
 */
export function withCloudForecast(settings, on) {
  const { cloudForecast, seeingForecast } = settings
  // On already, there was nothing new to agree to.
  return withForecasts(settings, { cloudForecast: on, seeingForecast: on && !cloudForecast ? (seeingForecast ?? true) : seeingForecast })
}

/**
 * @param {Settings} settings
 * @param {boolean} agreed  whether the position may go to Canada's weather service, for seeing
 * @returns {Settings}
 */
export const withSeeingForecast = (settings, agreed) =>
  withForecasts(settings, { cloudForecast: settings.cloudForecast, seeingForecast: agreed })

/**
 * What must be asked before a backup turns a forecast on. Agreeing on one device doesn't agree on
 * another, and a file from before Canada's weather service was named agrees to nothing about it (D-49).
 * @param {ForecastChoice} file
 * @param {ForecastChoice} device
 * @returns {'both' | 'cloud' | 'seeing' | null} which services to name, or null with nothing to ask
 */
export function forecastToAsk(file, device) {
  if (!file.cloudForecast) return null
  if (!device.cloudForecast) return (file.seeingForecast ?? device.seeingForecast ?? true) ? 'both' : 'cloud'
  return file.seeingForecast && !device.seeingForecast ? 'seeing' : null
}

/**
 * @param {Settings} file
 * @param {ForecastChoice} device
 * @param {boolean} agreed  the answer to what `forecastToAsk` says to ask
 * @returns {Settings} the file's, with nothing turned on that wasn't agreed to on this device
 */
export function restoredForecast(file, device, agreed) {
  const asked = forecastToAsk(file, device)
  const seeing = asked === 'both' || asked === 'seeing'
  return withForecasts(file, {
    cloudForecast: !!file.cloudForecast && (!!device.cloudForecast || agreed),
    seeingForecast: seeing ? agreed || device.seeingForecast : (file.seeingForecast ?? device.seeingForecast),
  })
}

/**
 * @param {Settings} settings
 * @returns {number} the seconds of one exposure to plan with
 */
export function subSecOf(settings) {
  return isSubSec(settings.subSec) ? settings.subSec : DEFAULT_SUB_SEC
}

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
 * @param {Pick<Mask, 'compassNorth'>} [marks]
 * @returns {Settings} with the new mask added and in use
 */
export function addMask(settings, name, points, { compassNorth } = {}) {
  const id = freeId(new Set(settings.horizons.map((mask) => mask.id)))
  /** @type {Mask} */
  const mask = { id, name, points, ...(compassNorth && { compassNorth }) }
  return { ...settings, horizons: [...settings.horizons, mask], horizonId: id }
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
 * For points whose north isn't the compass's: checked on the moon or a star (D-46), or imported.
 * @param {Settings} settings
 * @param {string} id
 * @param {HorizonPoint[]} points
 * @returns {Settings} as `replaceMask` gives it, without the mask's `compassNorth`. Unchanged when
 *   there is no such mask.
 */
export function checkedMask(settings, id, points) {
  if (!settings.horizons.some((mask) => mask.id === id)) return settings
  const replaced = replaceMask(settings, id, points)
  const horizons = replaced.horizons.map((mask) => {
    if (mask.id !== id) return mask
    const { compassNorth, ...rest } = mask
    return rest
  })
  return { ...replaced, horizons }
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
 * @param {Gear} settings
 * @returns {{ rigs: Rig[], filters: Filter[] }} the scopes and filters to plan with. There is one
 *   wheel, so every scope holds every filter.
 */
export function gearOf({ rigs, filters }) {
  const wheel = filters.map(({ id }) => id)
  return { rigs: rigs.map((rig) => ({ ...rig, filters: wheel })), filters }
}

/**
 * @param {Gear} settings
 * @returns {boolean} whether any scope or filter is set up
 */
export const hasGear = ({ rigs, filters }) => rigs.length > 0 || filters.length > 0

/** @returns {Gear} the example gear as it is saved. The previews were made for it, and know it by its ids. */
export const exampleGear = () => ({ rigs: RIGS.map(({ filters: _, ...rig }) => rig), filters: [...FILTERS] })

/** Random, so an id is never one that saved angles or hours still name from something removed. */
function newId(/** @type {string} */ kind, /** @type {{ id: string }[]} */ taken) {
  /** @type {string} */
  let id
  do id = `${kind}-${Math.random().toString(36).slice(2, 8)}`
  while (taken.some((other) => other.id === id))
  return id
}

/**
 * @param {Settings} settings
 * @param {import('./gear.js').RigSpec} spec
 * @param {string | null} id  the scope to change, or null to add one
 * @returns {Settings} a changed scope keeps its id, which previews and saved angles are keyed by
 */
export function withRig(settings, spec, id) {
  const before = settings.rigs
  const rigs =
    id === null
      ? [...before, { ...spec, id: newId('rig', before) }]
      : before.map((rig) => (rig.id === id ? { ...rig, ...spec } : rig))
  return { ...settings, rigs }
}

/**
 * @param {Settings} settings
 * @param {string} id
 * @returns {Settings}
 * @throws {Error} when it is the only scope
 */
export function withoutRig(settings, id) {
  const rigs = settings.rigs.filter((rig) => rig.id !== id)
  if (!rigs.length) throw new Error('The last scope can’t be removed.')
  return { ...settings, rigs }
}

/**
 * @param {Settings} settings
 * @param {import('./gear.js').FilterFields} spec
 * @param {string | null} id  the filter to change, or null to add one at the end of the wheel
 * @returns {Settings}
 */
export function withFilter(settings, spec, id) {
  const before = settings.filters
  if (id === null) return { ...settings, filters: [...before, { ...spec, id: newId('filter', before) }] }
  const filters = before.map((filter) => {
    if (filter.id !== id) return filter
    // What to search other people's images for named the filter as it was.
    const { search, ...rest } = filter
    return { ...rest, ...spec, ...(search !== undefined && spec.name === filter.name && { search }) }
  })
  return { ...settings, filters }
}

/**
 * @param {Settings} settings
 * @param {string} id
 * @returns {Settings}
 */
export function withoutFilter(settings, id) {
  return { ...settings, filters: settings.filters.filter((filter) => filter.id !== id) }
}

/**
 * @param {Settings} settings
 * @param {string} id
 * @param {-1 | 1} by  one slot earlier or later
 * @returns {Settings}
 */
export function movedFilter(settings, id, by) {
  const filters = [...settings.filters]
  const from = filters.findIndex((filter) => filter.id === id)
  const to = from + by
  const [one, other] = [filters[from], filters[to]]
  if (!one || !other) return settings
  filters[from] = other
  filters[to] = one
  return { ...settings, filters }
}

/**
 * @param {Settings} settings
 * @param {Gear} gear
 * @returns {Settings} with those scopes and filters in place of all before, and nothing else changed
 */
export const withGear = (settings, { rigs, filters }) => ({ ...settings, rigs, filters })

/**
 * @param {Settings} settings
 * @returns {Settings} with the example scopes and filters in place of all before
 */
export const withExampleGear = (settings) => withGear(settings, exampleGear())

/**
 * @template {{ id: string }} T
 * @param {unknown} saved
 * @param {(value: unknown) => value is T} usable
 * @returns {T[] | null} those that can be used, each id once, or null when the list itself can't be
 */
function toGear(saved, usable) {
  if (!Array.isArray(saved)) return null
  const kept = saved.filter(usable).filter((item, i, all) => all.findIndex((other) => other.id === item.id) === i)
  return saved.length && !kept.length ? null : kept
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
    const { compassNorth, ...rest } = mask
    return {
      ...rest,
      id: /** @type {string} */ (id),
      name: nameOf(mask),
      ...(compassNorth === true && { compassNorth }),
    }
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
  const { site, horizon, horizons, horizonId, rigs: savedRigs, filters: savedFilters, cloudForecast, seeingForecast, ...rest } = saved
  // Before format 3 of the backup, gear was saved only once it was edited, and everyone else planned
  // with the example gear. So a list that something saved lacks, or that can't be read, is the
  // example's, and nobody's gear goes when the app updates. An empty list means none.
  const unsaved = isObject(value) ? exampleGear() : { rigs: [], filters: [] }
  const rigs = toGear(savedRigs, isStoredRig) ?? unsaved.rigs
  const filters = toGear(savedFilters, isStoredFilter) ?? unsaved.filters
  const masks = toMasks(horizons)
  const chosen = masks.find((mask) => mask.id === horizonId) ?? masks[0]
  /** @type {Settings} */
  const settings = {
    ...rest,
    site: /** @type {Settings['site']} */ (site ?? null),
    horizons: masks,
    horizonId: chosen?.id ?? null,
    rigs,
    filters,
    // Nothing but a plain yes turns either on.
    ...(cloudForecast === true && { cloudForecast }),
    ...((seeingForecast === false || (seeingForecast === true && cloudForecast === true)) && { seeingForecast }),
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

/**
 * @param {Store} store
 * @returns {boolean} whether an AI agent may use the app. Nothing but a saved yes turns it on (D-49).
 */
export function loadAgentAccess(store) {
  try {
    return store.getItem(AGENT_KEY) === 'on'
  } catch {
    return false
  }
}

/**
 * @param {Store} store
 * @param {boolean} on
 * @returns {void}
 */
export function saveAgentAccess(store, on) {
  store.setItem(AGENT_KEY, on ? 'on' : 'off')
}

/**
 * @param {Store} store
 * @returns {DatedChoice[]} the saved choices, oldest first
 */
export function loadChoices(store) {
  try {
    /** @type {unknown} */
    const saved = JSON.parse(store.getItem(NIGHTS_KEY) ?? 'null')
    if (!Array.isArray(saved)) return []
    return saved.flatMap((entry) => {
      if (!isObject(entry) || typeof entry.date !== 'string') return []
      const { date, rigId, seeing, dropC } = entry
      return [
        {
          date,
          rigId: typeof rigId === 'string' ? rigId : null,
          seeing: SEEING.find((known) => known === seeing) ?? DEFAULT_SEEING,
          ...(isDropC(dropC) ? { dropC } : {}),
        },
      ]
    })
  } catch {
    return []
  }
}

/**
 * @param {Store} store
 * @param {DatedChoice[]} choices
 * @returns {void}
 */
export function saveChoices(store, choices) {
  store.setItem(NIGHTS_KEY, JSON.stringify(choices))
}

/**
 * @param {DatedChoice[]} choices
 * @param {string} date
 * @returns {Choice} what was picked for that night only: no scope and average seeing when nothing was
 */
export function choiceFor(choices, date) {
  const saved = choices.find((choice) => choice.date === date)
  const choice = { rigId: saved?.rigId ?? null, seeing: saved?.seeing ?? DEFAULT_SEEING }
  return saved?.dropC === undefined ? choice : { ...choice, dropC: saved.dropC }
}

/**
 * @param {DatedChoice[]} choices
 * @param {string} date
 * @param {Partial<Choice>} changes  an undefined `dropC` forgets the one typed
 * @returns {DatedChoice[]} with that night changed, and only the few most recently changed kept
 */
export function withChoice(choices, date, changes) {
  const others = choices.filter((choice) => choice.date !== date)
  const { dropC, ...choice } = { ...choiceFor(choices, date), ...changes }
  return [...others, { ...choice, ...(dropC !== undefined && { dropC }), date }].slice(-NIGHTS_KEPT)
}
