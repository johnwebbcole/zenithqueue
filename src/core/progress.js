/**
 * Hours collected, from the headers of the camera's image files. The script in scripts/progress.mjs
 * reads the folder, and the app imports the one small file it writes (D-37). Only the header cards
 * named here are ever read, so the site's coordinates can't reach that file (D-40).
 */
import { tonightAt } from './tonight.js'

/** @typedef {import('./gear.js').Filter} Filter */
/** @typedef {import('./score.js').Progress} Progress */
/** @typedef {import('./settings.js').Store} Store */
/** @typedef {import('./target.js').Target} Target */
/** @typedef {Partial<Record<typeof CARDS[number], string>>} Header  values as written, without quotes */
/**
 * @typedef {object} Frame  one light frame
 * @property {string} path  where it is, inside the folder read
 * @property {number} size  bytes
 * @property {string} object  '' when the header names none
 * @property {string} filter  '' when the header names none
 * @property {number} seconds  of exposure
 * @property {string | null} start  ISO time it began, or null when the header doesn't say
 * @property {string} camera
 */
/** @typedef {{ start: string, seconds: number, target: string | null, filter: string }} NightFrame */
/** @typedef {Record<string, Record<string, number>>} TargetHours  by target id, then filter */
/** @typedef {{ date: string, frames: NightFrame[] }} NightFrames  one night, by the evening's date, in time order */
/** @typedef {{ made: string, targets: TargetHours, nights: NightFrames[] }} Imported  what the app keeps of a file */
/**
 * @typedef {object} ProgressFile
 * @property {typeof APP} app
 * @property {number} format
 * @property {string} made  ISO time
 * @property {TargetHours} targets  a filter is its id, else the name in the header, else `NO_FILTER`
 * @property {NightFrames[]} nights  for measuring overhead
 */

const CARDS = /** @type {const} */ ([
  'OBJECT',
  'FILTER',
  'EXPTIME',
  'EXPOSURE',
  'DATE-OBS',
  'IMAGETYP',
  'FRAME',
  'STACKCNT',
  'NCOMBINE',
  'INSTRUME',
])
const CARD_LENGTH = 80
const APP = 'zenithqueue-progress'
const FORMAT = 1
const KEY = 'zenithqueue.progress'
/** Enough to measure how long things take on the gear as it is now, without filling the device's storage. */
export const NIGHTS_KEPT = 30
/** The key for frames whose header names no filter. */
export const NO_FILTER = 'none'

const NOT_HOURS = 'This isn’t a ZenithQueue hours file.'
const NEWER = 'This file was made by a newer version of ZenithQueue. Update the app, then import it.'
const DAMAGED = 'This file is damaged, so it can’t be imported.'

/**
 * @param {string} text  the start of a FITS file, a byte to each character
 * @returns {Header | null} the cards used here, or null when it isn't FITS or `END` isn't reached
 */
export function readHeader(text) {
  if (!text.startsWith('SIMPLE  =')) return null
  /** @type {Header} */
  const header = {}
  for (let at = 0; at + CARD_LENGTH <= text.length; at += CARD_LENGTH) {
    const card = text.slice(at, at + CARD_LENGTH)
    const key = card.slice(0, 8).trimEnd()
    if (key === 'END') return header
    const wanted = CARDS.find((name) => name === key)
    if (!wanted || card.slice(8, 10) !== '= ') continue
    const written = card.slice(10).trimStart()
    const quoted = /^'((?:[^']|'')*)'/.exec(written)?.[1]
    const value = quoted === undefined ? (written.split('/')[0] ?? '') : quoted.replace(/''/g, "'")
    header[wanted] = value.trim()
  }
  return null
}

/** @returns {string | null} FITS times are universal unless they say otherwise */
function startOf(/** @type {string | undefined} */ written) {
  if (!written?.includes('T')) return null
  const time = new Date(/(Z|[+-]\d\d:?\d\d)$/.test(written) ? written : `${written}Z`)
  return Number.isNaN(+time) ? null : time.toISOString()
}

/**
 * @param {Header} header
 * @param {string} path
 * @param {number} size
 * @returns {{ frame: Frame, skip: null } | { frame: null, skip: string }} the light frame, or why
 *   the file isn't one
 */
export function frameFrom(header, path, size) {
  const skip = (/** @type {string} */ reason) => ({ frame: null, skip: reason })
  const file = path.slice(path.lastIndexOf('/') + 1)
  const kind = header.IMAGETYP ?? header.FRAME ?? file.split('_')[0] ?? ''
  if (/dark|flat|bias/i.test(kind)) return skip('dark, flat or bias')
  // A stack repeats the time of the frames in it.
  const stacked = Number(header.STACKCNT) > 1 || Number(header.NCOMBINE) > 1
  if (stacked || /master/i.test(kind) || /^(stack|master)/i.test(file)) return skip('stacked')
  if (/^preview_/i.test(file)) return skip('preview')
  const seconds = Number(header.EXPTIME ?? header.EXPOSURE)
  if (!(seconds > 0 && Number.isFinite(seconds))) return skip('no exposure time')
  const frame = {
    path,
    size,
    object: header.OBJECT ?? '',
    filter: header.FILTER ?? '',
    seconds,
    start: startOf(header['DATE-OBS']),
    camera: header.INSTRUME ?? '',
  }
  return { frame, skip: null }
}

/** Only letters and digits count, without their accents. */
const plain = (/** @type {string} */ name) =>
  name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')

/**
 * @param {string} name  as typed into the camera's controller
 * @param {Target[]} targets
 * @returns {Target | null} the one with that whole name, ignoring case, spaces and punctuation
 */
export function matchTarget(name, targets) {
  const wanted = plain(name)
  if (!wanted) return null
  return targets.find(({ names }) => names.some((known) => plain(known) === wanted)) ?? null
}

/**
 * @param {string} name  as typed into the camera's controller
 * @param {Filter[]} filters
 * @returns {string | null} the id of the filter of that name, with or without its maker's
 */
export function matchFilter(name, filters) {
  const wanted = plain(name)
  if (!wanted) return null
  const match = filters.find((filter) =>
    [filter.id, filter.name, filter.search ?? '', filter.name.replace(/^\S+\s+/, '')].some(
      (known) => plain(known) === wanted,
    ),
  )
  return match?.id ?? null
}

/**
 * Add up light frames. A frame met twice counts once: one camera can't begin two at the same time.
 * @param {Frame[]} frames
 * @param {{ targets: Target[], filters: Filter[], made: Date, timeZone: string }} options
 *   `timeZone` settles which evening each frame belongs to
 * @returns {{
 *   progress: ProgressFile,
 *   unmatched: { name: string, frames: number, hours: number }[],
 *   strangeFilters: string[],
 *   noObject: string[],
 *   repeats: string[],
 * }} the file, and what to tell the person who ran the script
 */
export function totalHours(frames, { targets, filters, made, timeZone }) {
  /** @type {Map<string, Frame>} */
  const unique = new Map()
  /** @type {string[]} */
  const repeats = []
  for (const frame of frames) {
    const key = JSON.stringify(
      frame.start
        ? [frame.start, frame.camera]
        : [frame.path.slice(frame.path.lastIndexOf('/') + 1), frame.size, frame.seconds, frame.object],
    )
    const kept = unique.get(key)
    if (!kept) unique.set(key, frame)
    else if (!matchTarget(kept.object, targets) && matchTarget(frame.object, targets)) {
      unique.set(key, frame)
      repeats.push(kept.path)
    } else repeats.push(frame.path)
  }

  /** @type {Map<string, Map<string, number>>} */
  const seconds = new Map()
  /** @type {Map<string, { name: string, frames: number, seconds: number }>} */
  const unknown = new Map()
  /** @type {Set<string>} */
  const strange = new Set()
  /** @type {string[]} */
  const noObject = []
  /** @type {Map<string, NightFrame[]>} */
  const nights = new Map()

  for (const frame of unique.values()) {
    const target = matchTarget(frame.object, targets)
    const known = matchFilter(frame.filter, filters)
    if (frame.filter && !known) strange.add(frame.filter)
    const filter = known ?? (frame.filter || NO_FILTER)

    if (target) {
      const byFilter = seconds.get(target.id) ?? new Map()
      seconds.set(target.id, byFilter.set(filter, (byFilter.get(filter) ?? 0) + frame.seconds))
    } else if (!frame.object) noObject.push(frame.path)
    else {
      const entry = unknown.get(plain(frame.object)) ?? { name: frame.object, frames: 0, seconds: 0 }
      entry.frames++
      entry.seconds += frame.seconds
      unknown.set(plain(frame.object), entry)
    }

    // Every light frame shows how a night went, whether or not its name is known.
    if (frame.start) {
      const date = tonightAt(new Date(frame.start), { tz: timeZone })
      const night = nights.get(date) ?? []
      nights.set(date, night)
      night.push({ start: frame.start, seconds: frame.seconds, target: target?.id ?? null, filter })
    }
  }

  const hoursIn = (/** @type {[string, number]} */ [key, total]) =>
    /** @type {[string, number]} */ ([key, total / 3600])
  return {
    progress: {
      app: APP,
      format: FORMAT,
      made: made.toISOString(),
      targets: Object.fromEntries(
        [...seconds]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([id, byFilter]) => [id, Object.fromEntries([...byFilter].map(hoursIn))]),
      ),
      nights: [...nights]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, night]) => ({ date, frames: night.sort((a, b) => a.start.localeCompare(b.start)) })),
    },
    unmatched: [...unknown.values()].map(({ name, frames: count, seconds: total }) => ({
      name,
      frames: count,
      hours: total / 3600,
    })),
    strangeFilters: [...strange],
    noObject,
    repeats,
  }
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * @param {unknown} value
 * @returns {value is TargetHours}
 */
const isTargetHours = (value) =>
  isObject(value) &&
  Object.values(value).every(
    (byFilter) =>
      isObject(byFilter) &&
      Object.values(byFilter).every((hours) => typeof hours === 'number' && hours >= 0 && Number.isFinite(hours)),
  )

/** @returns {value is NightFrame} */
const isNightFrame = (/** @type {unknown} */ value) =>
  isObject(value) &&
  typeof value.start === 'string' &&
  !Number.isNaN(Date.parse(value.start)) &&
  typeof value.seconds === 'number' &&
  value.seconds > 0 &&
  (value.target === null || typeof value.target === 'string') &&
  typeof value.filter === 'string'

/**
 * @param {unknown} value
 * @returns {value is NightFrames[]}
 */
const isNights = (value) =>
  Array.isArray(value) &&
  value.every(
    (night) =>
      isObject(night) && typeof night.date === 'string' && Array.isArray(night.frames) && night.frames.every(isNightFrame),
  )

/** @returns {NightFrames[]} the latest few */
const latest = (/** @type {NightFrames[]} */ nights) =>
  nights.toSorted((a, b) => a.date.localeCompare(b.date)).slice(-NIGHTS_KEPT)

/**
 * @param {string} text  what a chosen file holds
 * @returns {{ progress: Imported, error: null } | { progress: null, error: string }} the hours in
 *   it, or why it can't be imported
 */
export function parseProgress(text) {
  const reject = (/** @type {string} */ error) => ({ progress: null, error })
  /** @type {unknown} */
  let file
  try {
    file = JSON.parse(text)
  } catch {
    return reject(NOT_HOURS)
  }
  if (!isObject(file) || file.app !== APP) return reject(NOT_HOURS)
  const { format, made, targets, nights = [] } = file
  if (typeof format !== 'number') return reject(DAMAGED)
  if (format > FORMAT) return reject(NEWER)
  if (typeof made !== 'string' || Number.isNaN(Date.parse(made)) || !isTargetHours(targets)) return reject(DAMAGED)
  if (!isNights(nights)) return reject(DAMAGED)
  return { progress: { made, targets, nights: latest(nights) }, error: null }
}

/**
 * @param {Store} store
 * @returns {Imported | null} the hours last imported on this device
 */
export function loadProgress(store) {
  try {
    /** @type {unknown} */
    const saved = JSON.parse(store.getItem(KEY) ?? 'null')
    if (!isObject(saved)) return null
    // Hours saved before the app kept the nights have none.
    const { made, targets, nights } = saved
    if (typeof made !== 'string' || !isTargetHours(targets)) return null
    return { made, targets, nights: isNights(nights) ? nights : [] }
  } catch {
    return null
  }
}

/**
 * Keep imported hours, in place of any before. They stay out of the settings, since the file
 * they came from can be imported again.
 * @param {Store} store
 * @param {Imported} imported
 * @returns {void}
 */
export function saveProgress(store, imported) {
  store.setItem(KEY, JSON.stringify(imported))
}

/**
 * @param {Imported | null} imported
 * @param {string} targetId
 * @returns {number} hours in every filter together, to the whole second
 */
export function collectedHours(imported, targetId) {
  const hours = Object.values(imported?.targets[targetId] ?? {}).reduce((sum, h) => sum + h, 0)
  return Math.round(hours * 3600) / 3600
}

/**
 * @param {string} key  what a file lists hours under
 * @param {Filter[]} filters
 * @returns {string} the filter's name, or the key itself for one not known
 */
export function filterName(key, filters) {
  if (key === NO_FILTER) return 'No filter named'
  return filters.find(({ id }) => id === key)?.name ?? key
}

/**
 * The script matches names against the example filters only, so one of your own is listed under the
 * name in the header, and is matched here.
 * @param {string} key  what a file lists hours under
 * @param {Filter[]} wheel
 * @returns {Filter | null} the filter in the wheel with that id, else of that name
 */
export function wheelFilter(key, wheel) {
  if (key === NO_FILTER) return null
  const id = wheel.some((filter) => filter.id === key) ? key : matchFilter(key, wheel)
  return wheel.find((filter) => filter.id === id) ?? null
}

/**
 * @param {Record<string, number>} byFilter  a target's hours, as the file lists them
 * @param {Filter[]} wheel
 * @param {Filter[]} examples  to name a filter that has left the wheel
 * @returns {{ key: string, name: string, hours: number }[]} a line for each filter, adding together
 *   what turns out to be one
 */
export function hoursByFilter(byFilter, wheel, examples) {
  /** @type {Map<string, { key: string, name: string, hours: number }>} */
  const lines = new Map()
  for (const [listed, hours] of Object.entries(byFilter)) {
    const filter = wheelFilter(listed, wheel)
    const key = filter?.id ?? listed
    const line = lines.get(key) ?? { key, name: filter?.name ?? filterName(listed, examples), hours: 0 }
    line.hours += hours
    lines.set(key, line)
  }
  return [...lines.values()]
}

/**
 * @param {Imported | null} imported
 * @param {Record<string, number>} [goals]  hours wanted, by target id
 * @returns {Record<string, Progress>} for each target with hours or a goal
 */
export function progressByTarget(imported, goals = {}) {
  const ids = new Set([...Object.keys(imported?.targets ?? {}), ...Object.keys(goals)])
  return Object.fromEntries(
    [...ids].map((id) => {
      const goalHours = goals[id]
      const hours = collectedHours(imported, id)
      return [id, goalHours === undefined ? { hours } : { hours, goalHours }]
    }),
  )
}

/**
 * @param {number} hours  collected so far
 * @param {number} goalHours  more than `hours`
 * @returns {number} what is left, to a tenth, rounded up
 */
export function hoursToGo(hours, goalHours) {
  return Math.ceil((goalHours - hours) * 10 - 1e-6) / 10
}

/**
 * @param {number} hours
 * @returns {string} to a tenth, rounded down, such as 4.5
 */
export function hoursText(hours) {
  if (hours > 0 && hours < 0.1) return 'under 0.1'
  return String(Math.floor(hours * 10 + 1e-6) / 10)
}
