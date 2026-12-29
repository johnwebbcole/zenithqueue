/**
 * The steps of tracing a tree line with the phone (D-46), with no screen, camera or clock in them.
 *
 * A phone measures from magnetic north. Each reading is turned to true north once, as it arrives
 * here, so every direction in a session is true and nothing after that corrects it again.
 */
import { brightObjectAt, brightObjects, whyNothing } from './brightObjects.js'
import { declination, toTrue } from './declination.js'
import { compassName } from './horizon.js'
import { MIN_TAPS, coverageGaps, isLargeShift, shiftBetween, shiftPoints, steadyAim, tapsToPoints } from './trace.js'

/** @typedef {import('./horizon.js').HorizonPoint} HorizonPoint */
/** @typedef {import('./sky.js').Site} Site */
/** @typedef {import('./trace.js').Tap} Tap */
/** @typedef {{ t: number, heading: number | null, height: number, north: 'known' | 'hold-flat' | 'none' }} Reading  heading is from the phone's own north */
/** @typedef {{ t: number, heading: number | null, height: number }} Direction  heading is from true north */
/** @typedef {{ az: number, alt: number }} Shift */
/** @typedef {'daylight' | 'none-up'} NoCheck  why there was nothing to check north on */
/**
 * How a trace ended.
 * @typedef {object} Traced
 * @property {HorizonPoint[]} points
 * @property {true} [compassNorth]  there only when north wasn't checked
 * @property {Shift} [shift]  how far a check moved the line
 * @property {string} [checkedOn]  the name of what it was checked on
 * @property {NoCheck} [noCheck]
 */
/**
 * What a check of north would do, before it is accepted.
 * @typedef {{ name: string, kind: 'moon' | 'star', shift: Shift, large: boolean, points: HorizonPoint[] }} Proposal
 */
/**
 * @typedef {object} TraceSession
 * @property {'intro' | 'find-north' | 'mark' | 'gaps' | 'check-north' | 'done'} step
 * @property {Site} site
 * @property {number} declination  degrees
 * @property {Direction[]} recent  the latest readings, oldest first
 * @property {Reading['north'] | null} north  null until a reading comes
 * @property {'mark' | 'check-north'} resume  where finding north leads
 * @property {Tap[]} marks  in the order they were made
 * @property {string} notice  what the last tap did, or why it did nothing
 * @property {string | null} target  the id of what north is being checked on
 * @property {Proposal | null} proposal
 * @property {Traced | null} result  once done
 */
/**
 * `aim` with null is the sensors stopping, as when the app is left.
 * @typedef {{ type: 'start' | 'mark' | 'undo' | 'keep-marking' | 'back' | 'retry' | 'accept' | 'skip' }
 *   | { type: 'aim', aim: Reading | null }
 *   | { type: 'finish' | 'finish-anyway' | 'check', date: Date }
 *   | { type: 'choose', id: string }} TraceEvent
 */

/** How long readings are kept, in milliseconds. A little more than one mark is averaged over. */
const RECENT_MS = 500
/** The phone counts as raised once its camera is higher than this, in degrees. */
const RAISED_DEG = -45
/** The crosshair is warned off the sun within this many degrees. */
export const SUN_WARN_DEG = 15

const RAD = Math.PI / 180

/**
 * @param {{ site: Site | null, support: { secure: boolean, camera: boolean, motion: boolean } }} has
 * @returns {string} why this device can't trace now, or '' when it can
 */
export function traceBlocker({ site, support }) {
  if (!support.secure) return 'Tracing needs a secure page. Open the app at its https address.'
  if (!support.camera) return 'Tracing needs a camera, and this browser offers none.'
  if (!support.motion) return 'Tracing needs motion sensors, and this browser offers none.'
  return site ? '' : 'Set your site first.'
}

/**
 * @param {Site} site
 * @param {Date} date
 * @returns {TraceSession}
 */
export const beginTrace = (site, date) => ({
  step: 'intro',
  site,
  declination: declination(site, date).deg,
  recent: [],
  north: null,
  resume: 'mark',
  marks: [],
  notice: '',
  target: null,
  proposal: null,
  result: null,
})

/**
 * @param {Pick<TraceSession, 'marks'>} session
 * @returns {HorizonPoint[]} the line so far, from true north
 */
export const tracedPoints = ({ marks }) => tapsToPoints(marks)

/**
 * @param {TraceSession} session
 * @returns {boolean} whether there are enough marks for a tree line
 */
export const canFinish = (session) => tracedPoints(session).length >= MIN_TAPS

/** @param {number} deg */
const whole = (deg) => Math.round(deg) || 0
/** @param {number} deg */
const tenths = (deg) => Math.round(deg * 10) / 10 || 0

/**
 * @param {number} az
 * @param {number} alt
 * @returns {string} such as "143° (southeast), 32° high"
 */
export const describeDirection = (az, alt) =>
  `${whole(az) % 360}° (${compassName(az)}), ${Math.abs(whole(alt))}° ${whole(alt) < 0 ? 'below level' : 'high'}`

/** @param {{ from: number, to: number }} gap */
export const describeGap = ({ from, to }) =>
  `Nothing between ${whole(from) % 360}° and ${whole(to) % 360}°${to < from ? ', going through north' : ''}.`

/**
 * @param {Shift} shift
 * @param {string} name  what it was checked on
 * @returns {string}
 */
export function describeShift({ az, alt }, name) {
  const [turn, lift] = [tenths(Math.abs(az)), tenths(Math.abs(alt))]
  const turned = turn ? `turned ${turn}° ${az > 0 ? 'clockwise' : 'counterclockwise'}` : ''
  const lifted = lift ? `${alt > 0 ? 'raised' : 'lowered'} ${lift}°` : ''
  const words = [turned, lifted].filter(Boolean).join(' and ')
  const to = name === 'Moon' ? 'the moon' : name
  return words ? `${words[0]?.toUpperCase()}${words.slice(1)} to match ${to}.` : `Already matches ${to}.`
}

const NO_CHECK = {
  daylight: 'The optional north check needs the moon until it is dark, and it isn’t well placed now.',
  'none-up': 'The optional north check needs the moon or a bright star, and none is well placed now.',
}

/**
 * @param {NoCheck} reason
 * @returns {string}
 */
export const describeNoCheck = (reason) => NO_CHECK[reason]

/**
 * @param {Traced} traced
 * @returns {string} what to say once it is saved
 */
export function describeTraced({ points, shift, checkedOn, noCheck }) {
  const start = `Traced with ${points.length} points, and ready to use.`
  if (shift) return `${start} ${describeShift(shift, checkedOn ?? '')}`
  return `${start} North is from the compass.${noCheck ? ` ${NO_CHECK[noCheck]}` : ''}`
}

/**
 * @param {{ az: number, alt: number }} sun
 * @param {Direction | null} aim
 * @returns {boolean} whether the sun is up and close to the crosshair
 */
export function nearSun(sun, aim) {
  if (!aim || aim.heading === null || sun.alt <= 0) return false
  const cos =
    Math.sin(sun.alt * RAD) * Math.sin(aim.height * RAD) +
    Math.cos(sun.alt * RAD) * Math.cos(aim.height * RAD) * Math.cos((sun.az - aim.heading) * RAD)
  return cos > Math.cos(SUN_WARN_DEG * RAD)
}

/**
 * @param {TraceSession} session
 * @returns {boolean} whether north has just been found with the phone lying flat
 */
export const mustRaise = ({ step, recent }) =>
  step === 'mark' && (recent.at(-1)?.height ?? 0) < RAISED_DEG

/**
 * The direction to mark, or why there is none.
 * @param {Direction[]} recent
 * @returns {{ heading: number, height: number } | string}
 */
function markable(recent) {
  const steady = steadyAim(recent)
  if (steady) return steady
  return (recent.at(-1)?.height ?? 0) < 0
    ? 'Raise the phone. It points almost straight down, where there is no direction.'
    : 'That is almost straight up, where there is no direction. Aim a little lower.'
}

/**
 * @param {TraceSession} session
 * @param {Reading | null} aim
 * @returns {TraceSession}
 */
function aimed(session, aim) {
  const north = aim?.north ?? null
  const known = north === 'known'
  /** @type {Direction[]} */
  let recent = []
  if (aim && known) {
    const { t, heading, height } = aim
    const direction = { t, heading: heading === null ? null : toTrue(heading, session.declination), height }
    recent = [...session.recent.filter((r) => t - r.t <= RECENT_MS), direction]
  }
  const next = { ...session, north, recent }
  if (session.step === 'find-north') return known ? { ...next, step: session.resume } : next
  // Lists and questions on show don't need north, so they stay until they are answered.
  const aiming = session.step === 'mark' || (session.step === 'check-north' && session.target && !session.proposal)
  if (known || !aiming) return next
  return { ...next, step: 'find-north', resume: session.step === 'mark' ? 'mark' : 'check-north' }
}

/**
 * @param {TraceSession} session
 * @param {'mark' | 'check-north'} step  one that aims the phone
 * @returns {TraceSession}
 */
const toAiming = (session, step) => ({
  ...session,
  step: session.north === 'known' ? step : 'find-north',
  resume: step,
})

/**
 * On to the check, or past it when there is nothing to check on.
 * @param {TraceSession} session
 * @param {Date} date
 * @returns {TraceSession}
 */
function toCheck(session, date) {
  const points = tracedPoints(session)
  if (brightObjects(session.site, date, points).length) {
    return { ...session, step: 'check-north', notice: '', target: null, proposal: null }
  }
  return { ...session, step: 'done', result: { points, compassNorth: true, noCheck: whyNothing(session.site, date) } }
}

/**
 * @param {TraceSession} session
 * @param {Date} date
 * @returns {TraceSession}
 */
function check(session, date) {
  const { target, site } = session
  if (session.step !== 'check-north' || !target || session.proposal) return session
  const actual = brightObjectAt(target, site, date)
  const steady = markable(session.recent)
  if (!actual || typeof steady === 'string') return { ...session, notice: typeof steady === 'string' ? steady : '' }
  const shift = shiftBetween({ az: steady.heading, alt: steady.height }, actual)
  const points = shiftPoints(tracedPoints(session), shift)
  const { name, kind } = actual
  return { ...session, notice: '', proposal: { name, kind, shift, large: isLargeShift(shift), points } }
}

/**
 * What an event does. One that doesn't belong to the step on show does nothing.
 * @param {TraceSession} session
 * @param {TraceEvent} event
 * @returns {TraceSession}
 */
export function traceStep(session, event) {
  const { step, resume, proposal } = session
  const marking = step === 'mark' || (step === 'find-north' && resume === 'mark')
  const checking = step === 'check-north' || (step === 'find-north' && resume === 'check-north')
  switch (event.type) {
    case 'start':
      return step === 'intro' ? { ...session, step: 'find-north' } : session
    case 'aim':
      return step === 'intro' || step === 'done' ? session : aimed(session, event.aim)
    case 'mark': {
      if (step !== 'mark') return session
      const steady = markable(session.recent)
      if (typeof steady === 'string') return { ...session, notice: steady }
      const { heading: az, height: alt } = steady
      const marks = [...session.marks, { az, alt, t: session.recent.at(-1)?.t ?? 0 }]
      return { ...session, marks, notice: `Marked ${describeDirection(az, alt)}.` }
    }
    case 'undo':
      if (!marking || !session.marks.length) return session
      return { ...session, marks: session.marks.slice(0, -1), notice: 'Took back the last mark.' }
    case 'finish':
      if (!marking || !canFinish(session)) return session
      if (coverageGaps(tracedPoints(session)).length) return { ...session, step: 'gaps' }
      return toCheck(session, event.date)
    case 'keep-marking':
      return step === 'gaps' ? toAiming(session, 'mark') : session
    case 'finish-anyway':
      return step === 'gaps' ? toCheck(session, event.date) : session
    case 'choose':
      return step === 'check-north' ? toAiming({ ...session, target: event.id, notice: '' }, 'check-north') : session
    case 'back':
      return checking ? { ...session, step: 'check-north', target: null, proposal: null, notice: '' } : session
    case 'check':
      return check(session, event.date)
    case 'retry':
      return proposal ? toAiming({ ...session, proposal: null }, 'check-north') : session
    case 'accept': {
      if (!proposal) return session
      const { points, shift, name } = proposal
      return { ...session, step: 'done', result: { points, shift, checkedOn: name } }
    }
    case 'skip':
      if (!checking) return session
      return { ...session, step: 'done', result: { points: tracedPoints(session), compassNorth: true } }
  }
}
