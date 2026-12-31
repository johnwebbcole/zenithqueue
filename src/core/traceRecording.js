/**
 * A recording of a trace, to find out afterwards what went wrong. Every reading, frame and tap goes
 * through `traceStep`, so a log of them, run again, gives the same line.
 *
 * It holds the tree line, so it leaves the app only when the person saves it (D-48). The site is left
 * out. So is the check on the moon or a star, since where one was seen, and when, gives the site away.
 */
import { beginTrace, traceStep } from './traceSession.js'

/** @typedef {import('./traceSession.js').TraceSession} TraceSession */
/** @typedef {import('./traceSession.js').TraceEvent} TraceEvent */
/** Times are in milliseconds, by the same clock as the readings, unless they are dates. */
/** @typedef {{ at: number, event: TraceEvent }} LoggedEvent */
/** @typedef {{ at: number } & Pick<TraceSession, 'step' | 'trouble' | 'focal' | 'notice'>} LoggedState  what the app made of it, from then on */
/** @typedef {{ file: string, from: number, to: number, width?: number, height?: number }} VideoPiece */
/** What the skyline was looked for in, unlike the video, which is compressed. @typedef {{ t: number, width: number, height: number, png: string }} SmallPicture  `png` is in base64, and `t` is its frame's */
/**
 * How it came to end: 'left' is a trace that was canceled.
 * @typedef {'' | 'finished' | 'left' | 'full'} Ended
 */
/**
 * @typedef {object} Recording
 * @property {'zenithqueue-trace'} format
 * @property {1} version
 * @property {string} app  the app's version
 * @property {string} browser
 * @property {string} started  a date, at `clock`
 * @property {number} clock
 * @property {number} declination  degrees
 * @property {Ended} ended
 * @property {number} ran  how long it ran, without time away from the app
 * @property {number} last  when something was last logged
 * @property {VideoPiece[]} video
 * @property {LoggedState[]} states
 * @property {SmallPicture[]} pictures
 * @property {LoggedEvent[]} events
 */

/** The longest recording, in milliseconds. */
export const MAX_MS = 5 * 60_000
/** The most its video and pictures may take, in bytes. */
export const MAX_BYTES = 200_000_000
/** Readings come many times a second, so longer than this between two is time away from the app. */
const AWAY_MS = 1000

const FORMAT = 'zenithqueue-trace'
const VERSION = 1

/**
 * @param {{ app: string, browser: string, date: Date, clock: number, declination: number }} about
 * @returns {Recording}
 */
export const startLog = ({ app, browser, date, clock, declination }) => ({
  format: FORMAT,
  version: VERSION,
  app,
  browser,
  started: date.toISOString(),
  clock,
  declination,
  ended: '',
  ran: 0,
  last: clock,
  video: [],
  states: [],
  pictures: [],
  events: [],
})

/** Whether the line is made, and all that is left is to check north. @param {TraceSession} session */
const isTraced = ({ step }) => step === 'check-north' || step === 'done'

/**
 * @param {Recording} log  changed in place, since readings come 60 times a second
 * @param {number} at
 * @returns {void}
 */
export function logTime(log, at) {
  log.ran += Math.min(Math.max(0, at - log.last), AWAY_MS)
  log.last = at
}

/**
 * Add an event, unless the recording has ended. The one that finishes the line ends it.
 * @param {Recording} log  changed in place
 * @param {number} at
 * @param {TraceEvent} event
 * @param {TraceSession} was
 * @param {TraceSession} now  after the event
 * @returns {void}
 */
export function logEvent(log, at, event, was, now) {
  if (log.ended) return
  logTime(log, at)
  log.events.push({ at, event })
  const { step, trouble, focal, notice } = now
  if (step !== was.step || trouble !== was.trouble || focal !== was.focal || notice !== was.notice) {
    log.states.push({ at, step, trouble, focal, notice })
  }
  if (isTraced(now)) log.ended = 'finished'
}

/**
 * @param {Recording} log
 * @param {number} bytes  what its video and pictures take
 * @returns {boolean} whether it is as long or as large as it may be
 */
export const isFull = ({ ran }, bytes) => ran >= MAX_MS || bytes >= MAX_BYTES

/**
 * @param {Recording} log
 * @returns {string} what its file holds
 */
export const writeRecording = (log) => JSON.stringify(log)

/**
 * @param {string} text  what `writeRecording` gave
 * @returns {Recording}
 * @throws {Error} saying in plain words why it can't be used
 */
export function readRecording(text) {
  /** @type {Recording | null} */
  let log = null
  try {
    log = JSON.parse(text, (key, value) => (key === 'date' ? new Date(value) : value))
  } catch {
    // Said below.
  }
  if (log?.format !== FORMAT) throw new Error('This isn’t a recording of a trace')
  if (log.version !== VERSION) throw new Error('This recording was made by another version of ZenithQueue')
  return log
}

/**
 * Any site will do, since the declination was recorded and nothing else here depends on it.
 * @type {import('./sky.js').Site}
 */
const NOWHERE = { name: '', lat: 0, lon: 0, elevM: 0, tz: 'UTC' }

/**
 * Run a trace again. In another browser, or in Node, the last digits can differ, since each rounds sines
 * its own way.
 * @param {Recording} recording
 * @returns {TraceSession} as it was when the recording ended. `tracedPoints` gives its line. Ignore its
 *   `site`, and whether it ends at the check of north or done.
 */
export function replay({ started, declination, events }) {
  return events.reduce((session, { event }) => traceStep(session, event), {
    ...beginTrace(NOWHERE, new Date(started)),
    declination,
  })
}

/**
 * Git and the publish check know these files by how their names begin.
 * @param {Date} began
 * @param {string[]} videos  each piece's file ending
 * @returns {{ log: string, videos: string[] }}
 */
export function recordingNames(began, videos) {
  const two = (/** @type {number} */ n) => String(n).padStart(2, '0')
  const day = [began.getFullYear(), two(began.getMonth() + 1), two(began.getDate())].join('-')
  const name = `${FORMAT}-${day}-${two(began.getHours())}${two(began.getMinutes())}${two(began.getSeconds())}`
  return { log: `${name}.json`, videos: videos.map((ending, i) => `${name}-${i + 1}.${ending}`) }
}

/**
 * @param {number} ms
 * @returns {string} such as `2 minutes 5 seconds`
 */
export function timeText(ms) {
  const all = Math.floor(ms / 1000)
  const count = (/** @type {number} */ n, /** @type {string} */ unit) => (n ? `${n} ${unit}${n === 1 ? '' : 's'}` : '')
  return [count(Math.floor(all / 60), 'minute'), count(all % 60, 'second')].filter(Boolean).join(' ') || '0 seconds'
}

/**
 * @param {number} bytes
 * @returns {string} such as `1.5 MB`
 */
export function sizeText(bytes) {
  const mb = bytes / 1e6
  return `${mb < 10 ? Math.max(0.1, mb).toFixed(1) : Math.round(mb)} MB`
}
