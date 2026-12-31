import { frameArcmin, wheelOf } from './gear.js'
import { moonAllows, moonFrom, moonThrough } from './moon.js'
import { bestFilter, isTooSmall, scoreTarget } from './score.js'
import { clearWindows, meridianCrossing, sunriseOn, trackTarget } from './sky.js'

/** @typedef {import('./sky.js').Site} Site */
/** @typedef {import('./sky.js').Night} Night */
/** @typedef {import('./target.js').Target} Target */
/** @typedef {import('./sky.js').ClearWindow} ClearWindow */
/** @typedef {import('./gear.js').Filter} Filter */
/**
 * @typedef {object} ClearTarget
 * @property {Target} target
 * @property {Filter} filter  the one in the wheel that suits it best
 * @property {ClearWindow[]} windows  every window of the night with that filter, short ones too
 * @property {boolean} mosaic  larger than the rig's frame
 * @property {boolean} tooSmall  for this rig's automatic plan. It can still be chosen by hand (D-47).
 * @property {import('./score.js').Score} score
 * @property {Date | null} [crossing]  when it crosses the meridian, if it does that night
 * @property {import('./score.js').Progress} [progress]  hours collected and wanted, when either is known
 */
/**
 * @typedef {object} NightOptions
 * @property {Site} site
 * @property {import('./horizon.js').HorizonPoint[]} trees
 * @property {import('./gear.js').Rig} rig
 * @property {Filter[]} filters  every filter known; the rig says which are in its wheel
 * @property {Night} night
 * @property {Record<string, import('./score.js').Progress>} [progress]  by target id
 */

/** How far above the trees a target has to be. */
export const MARGIN_DEG = 2
/** A target needs one stretch at least this long. */
export const MIN_WINDOW_MINUTES = 90

/**
 * @param {Target} target
 * @param {import('./gear.js').Rig} rig
 * @returns {boolean} whether it is larger than the rig's frame
 */
export function needsMosaic(target, rig) {
  // The frame can be turned to suit the target, so compare long side with long side.
  const [width, height] = frameArcmin(rig)
  const [long, short] = target.sizeArcmin
  return long > Math.max(width, height) || short > Math.min(width, height)
}

const minutesIn = (/** @type {ClearWindow[]} */ windows) => windows.reduce((sum, w) => sum + w.minutes, 0)

/**
 * `trackTarget` for one site and night, remembering each answer, so that planning several scopes,
 * with the moon and without, works out each target's track once. A track depends on nothing else,
 * not the scope, the trees or the limits. Make a new one for each calculation, and it can't go stale.
 * @param {Site} site
 * @param {Night} night
 * @returns {(target: Target) => import('./sky.js').TrackPoint[]}
 */
export function tracksThrough(site, night) {
  // A plain copy, as in `clearTargets`.
  const plain = { ...site }
  /** @type {Map<Target, import('./sky.js').TrackPoint[]>} */
  const known = new Map()
  return (target) => {
    const track = known.get(target) ?? trackTarget(target, plain, night.start, night.end)
    known.set(target, track)
    return track
  }
}

/**
 * One target through one night: its track, the best filter, the windows that filter leaves once
 * the moon is allowed for, and whether the target fits the frame.
 * @param {Target} target
 * @param {NightOptions & { chosen?: Filter }} options  `chosen` is a filter to use in place of the best one
 * @param {(date: Date) => import('./moon.js').MoonPoint} [moon]  shared between targets, to work each step out once
 * @param {(target: Target) => import('./sky.js').TrackPoint[]} [tracks]  from `tracksThrough`, for this site and night
 * @returns {{
 *   target: Target,
 *   track: import('./sky.js').TrackPoint[],
 *   limits: { minAltDeg: number, marginDeg: number },
 *   filter: Filter | undefined,
 *   windows: ClearWindow[],
 *   moonMinutes: number,
 *   mosaic: boolean,
 * }} no windows without a filter. `moonMinutes` is the clear time the moon takes away, worked out
 *   only when read.
 */
export function targetNight(
  target,
  { site, trees, rig, filters, night, chosen },
  moon = moonThrough(site),
  tracks = tracksThrough(site, night),
) {
  const limits = { minAltDeg: rig.minAltDeg, marginDeg: MARGIN_DEG }
  const track = tracks(target)
  const filter = chosen ?? bestFilter(target, wheelOf(rig, filters))
  const windows = filter
    ? clearWindows(track, trees, limits, (time) => moonAllows(filter, moonFrom(target, moon(time))))
    : []
  /** @type {number | undefined} */
  let taken
  return {
    target,
    track,
    limits,
    filter,
    windows,
    // Only a target's own page asks, and it takes a second pass through the track.
    get moonMinutes() {
      return (taken ??= filter ? minutesIn(clearWindows(track, trees, limits)) - minutesIn(windows) : 0)
    },
    mosaic: needsMosaic(target, rig),
  }
}

/** @returns {number} the mean altitude over a window, in degrees */
function averageAlt(/** @type {import('./sky.js').TrackPoint[]} */ track, /** @type {ClearWindow} */ { start, end }) {
  const inside = track.filter(({ time }) => time >= start && time <= end)
  return inside.reduce((sum, { alt }) => sum + alt, 0) / inside.length
}

/**
 * The targets clear for long enough in one stretch of the night, highest score first. Only the
 * stretches that are long enough count towards the score.
 * @param {Target[]} targets
 * @param {NightOptions} options
 * @param {(date: Date) => import('./moon.js').MoonPoint} [moon]  the site's moon, unless another is given
 * @param {(target: Target) => import('./sky.js').TrackPoint[]} [tracks]  from `tracksThrough`, for this site and night
 * @returns {ClearTarget[]}
 */
export function clearTargets(targets, options, moon, tracks) {
  return targets.flatMap(clearTargetThrough(options, moon, tracks)).sort((a, b) => b.score.total - a.score.total)
}

/**
 * `clearTargets` for one target at a time, for work that has to pause between them.
 * @param {NightOptions} options
 * @param {(date: Date) => import('./moon.js').MoonPoint} [moon]
 * @param {(target: Target) => import('./sky.js').TrackPoint[]} [tracks]
 * @returns {(target: Target) => ClearTarget[]} the target, or nothing when it isn't clear for long enough
 */
export function clearTargetThrough(options, moon, tracks) {
  // Plain copies. On screen these are reactive, so each read is tracked, and the sky is worked
  // out from them many thousands of times.
  const site = { ...options.site }
  const plain = { ...options, site, trees: options.trees.map(({ az, alt }) => ({ az, alt })) }
  const moonAtSite = moon ?? moonThrough(site)
  const tracked = tracks ?? tracksThrough(site, options.night)
  return (target) => {
    const { track, filter, windows, mosaic } = targetNight(target, plain, moonAtSite, tracked)
    const usable = windows
      .filter((w) => w.minutes >= MIN_WINDOW_MINUTES)
      .map((w) => ({ minutes: w.minutes, averageAlt: averageAlt(track, w) }))
    if (!filter || !usable.length) return []
    const progress = options.progress?.[target.id]
    const score = scoreTarget(target, usable, options.rig, filter, progress)
    const crossing = meridianCrossing(target, site, options.night)
    const tooSmall = isTooSmall(target, options.rig)
    return [{ target, filter, windows, mosaic, tooSmall, score, crossing, ...(progress && { progress }) }]
  }
}

/**
 * The evening's date of the night to plan: last evening's until the sun rises at the site, or until
 * noon when it hasn't risen by then.
 * @param {Date} now
 * @param {Site} site
 * @returns {string} YYYY-MM-DD
 */
export function tonightAt(now, site) {
  const evening = eveningOf(now, site.tz)
  const next = addDays(evening, 1)
  // After noon the sunrise to come is tomorrow's, so it can't have passed.
  const sunrise = sunriseOn(next, site)
  return sunrise && now >= sunrise ? next : evening
}

/**
 * The evening's date of the night a moment belongs to, counting each night from noon to noon.
 * @param {Date} time
 * @param {string} timeZone
 * @returns {string} YYYY-MM-DD
 */
export function eveningOf(time, timeZone) {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    hourCycle: 'h23',
  })
  const part = Object.fromEntries(format.formatToParts(time).map(({ type, value }) => [type, Number(value)]))
  const { year = 0, month = 1, day = 1, hour = 0 } = part
  // Step back on the calendar, not by hours, so daylight saving changes don't matter.
  return new Date(Date.UTC(year, month - 1, hour < 12 ? day - 1 : day)).toISOString().slice(0, 10)
}

/**
 * @param {string} text
 * @returns {boolean} whether it is a date that exists, as YYYY-MM-DD, from 1900 to 2199
 */
export function isDate(text) {
  if (!/^(19|20|21)\d\d-\d\d-\d\d$/.test(text)) return false
  const date = new Date(`${text}T00:00:00Z`)
  // A day past the end of its month would roll over into the next one.
  return !Number.isNaN(+date) && date.toISOString().startsWith(text)
}

/**
 * @param {string} date  YYYY-MM-DD
 * @param {number} days  to step forward, or back when negative
 * @returns {string} YYYY-MM-DD
 */
export function addDays(date, days) {
  // Step on the calendar in UTC, which has no daylight saving.
  const next = new Date(`${date}T00:00:00Z`)
  next.setUTCDate(next.getUTCDate() + days)
  return next.toISOString().slice(0, 10)
}

/**
 * @param {string} date  YYYY-MM-DD
 * @returns {string} such as Jan 8, 2027
 */
export function eveningName(date) {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date))
}

/**
 * @param {string} date  YYYY-MM-DD
 * @returns {string} such as Fri, Jan 8, to tell nights near each other apart
 */
export function nightName(date) {
  const format = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
  return format.format(new Date(date))
}

/**
 * A time as the clock at the site shows it, whatever the device's time zone.
 * @param {Date} time
 * @param {string} timeZone
 * @returns {string} such as 12:40 AM
 */
export function clockTime(time, timeZone) {
  const format = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' })
  // Some engines put a narrow no-break space before AM and PM.
  return format.format(time).replace(/\s/g, ' ')
}
