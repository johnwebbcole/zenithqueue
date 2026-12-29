/**
 * The steps of tracing a tree line with the phone (D-46), with no screen, camera or clock in them.
 *
 * A phone measures from magnetic north. Each reading is turned to true north once, as it arrives
 * here, so every direction in a session is true and nothing after that corrects it again.
 */
import { brightObjectAt, brightObjects, whyNothing } from './brightObjects.js'
import { declination, toTrue } from './declination.js'
import { compassName } from './horizon.js'
import {
  FOCAL_MAX_SPREAD,
  FOCAL_MIN_RANGE,
  addSamples,
  fitFocal,
  frameMatrix,
  nothingFound,
  pixelAim,
  skylineSamples,
  thinLine,
  unjoinedGaps,
  unmarkedLine,
} from './sweep.js'
import {
  MIN_TAPS,
  angleBetween,
  coverageGaps,
  isLargeShift,
  shiftBetween,
  shiftPoints,
  steadyAim,
  tapsToPoints,
  turnMatrix,
} from './trace.js'

/** @typedef {import('./horizon.js').HorizonPoint} HorizonPoint */
/** @typedef {import('./sky.js').Site} Site */
/** @typedef {import('./trace.js').Matrix} Matrix */
/** @typedef {import('./skyline.js').Skyline} Skyline */
/** @typedef {import('./sweep.js').Found} Found */
/** @typedef {import('./sweep.js').Mark} Mark */
/** @typedef {{ t: number, heading: number | null, height: number, matrix?: Matrix, north: 'known' | 'hold-flat' | 'none' }} Reading  heading and matrix are from the phone's own north */
/** @typedef {{ t: number, heading: number | null, height: number, matrix?: Matrix }} Direction  heading and matrix are from true north */
/** @typedef {{ width: number, height: number, angle: number }} FrameShape  in pixels, and `screen.orientation.angle` */
/** @typedef {FrameShape & { t: number, skyline: Skyline }} Frame  t is when it was read, by the same clock as the readings */
/**
 * What was last seen in the picture, to draw over it.
 * @typedef {FrameShape & { rows: (number | null)[], aims: (HorizonPoint | null)[] | null }} Look
 *   `aims` has the direction of each row from true north, once the field of view is known
 */
/** What keeps a frame from being used. @typedef {'' | 'fast' | 'glare' | 'unclear' | 'all-sky' | 'no-sky' | 'unsteady'} Trouble */
/** The steps that point the phone at the skyline. @typedef {'measure' | 'sweep' | 'mark'} Tracing */
/** @typedef {{ az: number, alt: number }} Shift */
/** @typedef {'daylight' | 'none-up'} NoCheck  why there was nothing to check north on */
/**
 * How a trace ended.
 * @typedef {object} Traced
 * @property {HorizonPoint[]} points
 * @property {true} [compassNorth]  there only when north wasn't checked
 * @property {Shift} [shift]  how far a check moved the line
 * @property {string} [checkedOn]  the name of what it was checked on
 * @property {{ swept: number, byHand: number }} [made]  there only when a sweep found some of it: the
 *   degrees it found, and the marks made
 * @property {NoCheck} [noCheck]
 */
/**
 * What a check of north would do, before it is accepted.
 * @typedef {{ name: string, kind: 'moon' | 'star', shift: Shift, large: boolean, points: HorizonPoint[] }} Proposal
 */
/**
 * @typedef {object} TraceSession
 * @property {'intro' | 'find-north' | Tracing | 'gaps' | 'check-north' | 'done'} step
 * @property {Site} site
 * @property {HorizonPoint[] | null} line  a saved tree line whose north is being checked. Null in a trace.
 * @property {number} declination  degrees
 * @property {Direction[]} recent  the latest readings, oldest first
 * @property {Reading['north'] | null} north  null until a reading comes
 * @property {Tracing | 'check-north'} resume  where finding north, or going back from the gaps, leads
 * @property {Mark[]} marks  in the order they were made
 * @property {number} run  given to each mark. It goes up whenever a sweep may have found something since.
 * @property {string} notice  what the last tap did, or why it did nothing
 * @property {number} noticeAt  when that was, by the readings' clock
 * @property {(import('./sweep.js').TiltSample & { t: number })[]} tilts  while measuring
 * @property {number | null} measuringSince  the time of the first frame
 * @property {boolean} stuck  whether measuring has gone on too long
 * @property {number | null} focal  in pixels of a frame, once measured
 * @property {Found} found  what the sweep saw, from true north
 * @property {boolean} paused
 * @property {number} darks  dark frames in a row
 * @property {Trouble} trouble
 * @property {Look | null} look
 * @property {string | null} target  the id of what north is being checked on
 * @property {Proposal | null} proposal
 * @property {Traced | null} result  once done
 */
/**
 * `aim` with null is the sensors stopping, as when the app is left.
 * @typedef {{ type: 'start' | 'mark' | 'undo' | 'keep-going' | 'back' | 'retry' | 'accept' | 'skip' }
 *   | { type: 'by-hand' | 'by-sweep' | 'measure-again' | 'pause' | 'resume' }
 *   | { type: 'aim', aim: Reading | null }
 *   | { type: 'frame', frame: Frame }
 *   | { type: 'finish' | 'finish-anyway' | 'check', date: Date }
 *   | { type: 'choose', id: string }} TraceEvent
 */

// What a real phone may prove wrong about a sweep is here, together. None of it has been tried on one.

/** How much older a picture is than the sensor reading taken as it is read, in milliseconds. */
export const FRAME_LAG_MS = 0
/** The fastest turn or tilt that a frame is used at, in degrees a second. */
export const MAX_SWEEP_RATE = 10
/** How long a stretch of readings that speed is measured over, in milliseconds. */
const RATE_MS = 300
/** The least of one that says anything. */
const RATE_LEAST_MS = 100
/** A frame with no reading this close to it, in milliseconds, isn't used. */
const PAIR_MS = 100
/** Measuring the picture gives up after this long, in milliseconds. */
export const MEASURE_MS = 20_000
/** And uses only what it saw in this long, so that a bad start doesn't spoil it. */
const TILTS_MS = 10_000
/** The fewest frames that measure it. */
const MIN_TILTS = 8
/** This many dark frames in a row are the dark, not a finger over the lens. */
const MAX_DARKS = 3
/** Columns either side of the middle one that measuring looks at. */
const MIDDLE = 2
/** Once a sweep has found something, a gap this wide is worth a mention, in degrees. */
const SWEEP_GAP_DEG = 10
/** And one this wide shows on the chart. */
const MISSING_DEG = 3
/** How long what a tap did stays on show, in milliseconds. */
const NOTICE_MS = 3000

/** How long readings are kept, in milliseconds: long enough for a slow phone to measure a frame. */
const RECENT_MS = 1500
/** The phone counts as raised once its camera is higher than this, in degrees. */
const RAISED_DEG = -45
/** The crosshair is warned off the sun within this many degrees. */
export const SUN_WARN_DEG = 15

const RAD = Math.PI / 180

/**
 * @param {{ site: Site | null, support: { secure: boolean, camera: boolean, motion: boolean } }} has
 * @returns {{ kind: 'site' | 'device', reason: string } | null} why a trace can't start now, or null when it can.
 *   Saving a site settles a 'site' one; nothing on this screen settles a 'device' one.
 */
export function traceBlocker({ site, support }) {
  const device = (/** @type {string} */ reason) => ({ kind: /** @type {const} */ ('device'), reason })
  if (!support.secure) return device('Tracing needs a secure page. Open the app at its https address.')
  if (!support.camera) return device('Tracing needs a camera, and this browser offers none.')
  if (!support.motion) return device('Tracing needs motion sensors, and this browser offers none.')
  return site ? null : { kind: 'site', reason: 'Set your site first.' }
}

/**
 * @param {Site} site
 * @param {Date} date
 * @returns {TraceSession}
 */
export const beginTrace = (site, date) => ({
  step: 'intro',
  site,
  line: null,
  declination: declination(site, date).deg,
  recent: [],
  north: null,
  resume: 'measure',
  marks: [],
  run: 0,
  notice: '',
  noticeAt: 0,
  tilts: [],
  measuringSince: null,
  stuck: false,
  focal: null,
  found: nothingFound(),
  paused: false,
  darks: 0,
  trouble: '',
  look: null,
  target: null,
  proposal: null,
  result: null,
})

/**
 * A check of north on a tree line saved earlier, without tracing again (D-46). It starts as a trace
 * does, then goes straight to the check.
 * @param {Site} site
 * @param {Date} date
 * @param {HorizonPoint[]} line  from true north, as saved
 * @returns {TraceSession}
 */
export const beginCheck = (site, date, line) => ({ ...beginTrace(site, date), resume: 'check-north', line })

/** The parts of a session that the line comes from. @typedef {Pick<TraceSession, 'found' | 'marks'>} Parts */

/** The last answer for each `found`, which can hold many thousand samples. @type {WeakMap<Found, { marks: Mark[], line: HorizonPoint[] }>} */
const swept = new WeakMap()

/**
 * @param {Parts} parts  never changed in place, so the same two give the same answer
 * @returns {HorizonPoint[]} what the sweep found and no mark replaced
 */
function sweptLine({ found, marks }) {
  const last = swept.get(found)
  if (last?.marks === marks) return last.line
  const line = unmarkedLine(found, marks)
  swept.set(found, { marks, line })
  return line
}

/**
 * @param {Parts} parts
 * @returns {HorizonPoint[]} the line so far, from true north, with a point for each degree swept
 */
export const wholeLine = (parts) =>
  [...sweptLine(parts), ...tapsToPoints(parts.marks)].sort((a, b) => a.az - b.az)

/**
 * @param {Parts} parts
 * @returns {{ swept: number, byHand: number }} how many degrees the sweep gives, and how many points
 *   the marks do
 */
export const howMade = (parts) => ({
  swept: sweptLine(parts).length,
  byHand: tapsToPoints(parts.marks).length,
})

/**
 * @param {Parts} parts
 * @returns {HorizonPoint[]} the line to save, with no more points than it needs. Marks alone are all
 *   kept.
 */
export function tracedPoints(parts) {
  const line = wholeLine(parts)
  return howMade(parts).swept ? thinLine(line) : line
}

/**
 * @param {Parts} parts
 * @returns {{ from: number, to: number }[]} the stretches worth going back for
 */
export function traceGaps(parts) {
  const line = wholeLine(parts)
  return howMade(parts).swept ? unjoinedGaps(coverageGaps(line, SWEEP_GAP_DEG), parts.marks) : coverageGaps(line)
}

/**
 * @param {Parts} parts
 * @returns {{ from: number, to: number }[]} the directions a sweep hasn't found yet
 */
export const missingParts = (parts) => unjoinedGaps(coverageGaps(wholeLine(parts), MISSING_DEG), parts.marks)

/**
 * @param {Parts} parts
 * @returns {'' | 'partly' | 'whole'} whether the line goes all the way round, or does but for small gaps
 */
export function goesRound(parts) {
  if (traceGaps(parts).length) return ''
  return missingParts(parts).length ? 'partly' : 'whole'
}

/**
 * @param {Parts} parts
 * @returns {boolean} whether there is enough for a tree line
 */
export const canFinish = (parts) => wholeLine(parts).length >= MIN_TAPS

/**
 * @param {TraceSession} session
 * @returns {number} how much of the tilt it needs has been seen, 0 to 1
 */
export function measureProgress({ tilts }) {
  const heights = tilts.map(({ height }) => height)
  return tilts.length ? Math.min(1, (Math.max(...heights) - Math.min(...heights)) / FOCAL_MIN_RANGE) : 0
}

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

const NO_LATER_CHECK = {
  daylight: 'The moon isn’t well placed now. Stars can be used once it is dark.',
  'none-up':
    'Neither the moon nor a bright star is well placed and clear of your trees now. Try again later tonight or on another night.',
}

/**
 * @param {NoCheck} reason
 * @returns {string} why a saved line's north can't be checked now, and when to try
 */
export const describeNoLaterCheck = (reason) => NO_LATER_CHECK[reason]

/**
 * @param {Site} site
 * @param {Date} date
 * @param {HorizonPoint[]} line
 * @returns {string} why there is nothing to check a saved line on, or '' when there is
 */
export const whyNoLaterCheck = (site, date, line) =>
  brightObjects(site, date, line).length ? '' : describeNoLaterCheck(whyNothing(site, date))

/**
 * @param {Shift} shift
 * @param {string} name  what it was checked on
 * @returns {string} what to say once a saved line has been turned
 */
export const describeChecked = (shift, name) => `North checked. ${describeShift(shift, name)}`

/**
 * @param {Traced} traced
 * @returns {string} what to say once it is saved
 */
export function describeTraced({ points, made, shift, checkedOn, noCheck }) {
  const hand = made?.byHand ? `, ${made.byHand} ${made.byHand === 1 ? 'point' : 'points'} by hand` : ''
  const how = made ? `${made.swept}° of the skyline automatically${hand}` : `with ${points.length} points`
  const start = `Traced ${how}, and ready to use.`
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
 * @param {TraceSession['step']} step
 * @returns {step is Tracing}
 */
const isTracing = (step) => step === 'measure' || step === 'sweep' || step === 'mark'

/**
 * @param {TraceSession} session
 * @returns {boolean} whether north has just been found with the phone lying flat
 */
export const mustRaise = ({ step, recent }) => isTracing(step) && (recent.at(-1)?.height ?? 0) < RAISED_DEG

/**
 * @param {TraceSession} session
 * @returns {boolean} whether a camera frame would be of any use now
 */
export const wantsFrames = (session) =>
  (session.step === 'measure' || session.step === 'sweep') && !session.paused && !session.stuck && !mustRaise(session)

/** @type {Record<Trouble, string>} */
const TROUBLE = {
  '': '',
  fast: 'Slow down.',
  glare: 'Keep the sun out of the picture.',
  unclear: 'It can’t make out the skyline here. Keep turning, or put the crosshair on it and choose Mark.',
  'all-sky': 'Only sky. Tilt down until the treetops show.',
  'no-sky': 'No sky here. Tilt up until the treetops show.',
  unsteady: 'Keep the same edge in the middle, and tilt more slowly.',
}

/**
 * @param {TraceSession} session
 * @param {'' | 'partly' | 'whole'} [round]  whether the line goes all the way round, or does but for
 *   small gaps
 * @returns {string} what to do now, while the app looks for the skyline
 */
export function describeSweep(session, round = '') {
  const { step, trouble, notice, paused } = session
  if (step === 'measure') {
    if (trouble === 'unclear') return 'It needs a clear edge here: plain sky above, trees or a roof below.'
    return TROUBLE[trouble] || 'Point at a clear edge between sky and trees. Tilt the phone slowly up and down.'
  }
  if (notice) return notice
  if (paused) return 'Paused. To fix a wrong stretch, mark along the true line. To go on, choose Resume.'
  if (TROUBLE[trouble]) return TROUBLE[trouble]
  if (round === 'whole') return 'That is all the way round. Choose Finish.'
  if (round === 'partly') return 'All the way round, but for the hatched parts. Go over those again, or choose Finish.'
  return 'Turn slowly, keeping the skyline near the middle line.'
}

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
    const { t, heading, height, matrix } = aim
    const direction = {
      t,
      heading: heading === null ? null : toTrue(heading, session.declination),
      height,
      // The same correction, for the rest of the picture.
      ...(matrix && { matrix: turnMatrix(matrix, session.declination) }),
    }
    recent = [...session.recent.filter((r) => t - r.t <= RECENT_MS), direction]
  }
  const next = { ...session, north, recent }
  if (session.step === 'find-north') return known ? toAiming(next, session.resume) : next
  if (known) return next
  if (isTracing(session.step)) return toAiming(next, session.step)
  // Lists and questions on show don't need north, so they stay until they are answered.
  return session.step === 'check-north' && session.target && !session.proposal ? toAiming(next, 'check-north') : next
}

/** What starts afresh whenever the phone is pointed at the skyline again. */
const FRESH = { tilts: [], measuringSince: null, stuck: false, darks: 0, trouble: /** @type {const} */ ('') }

/**
 * @param {TraceSession} session
 * @param {Tracing | 'check-north'} step  one that aims the phone
 * @returns {TraceSession}
 */
const toAiming = (session, step) => ({
  ...session,
  ...FRESH,
  run: session.run + 1,
  step: session.north === 'known' ? step : 'find-north',
  resume: step,
  // Its directions still hold after a break. The bare rows of a frame don't.
  look: step === 'sweep' && session.look?.aims ? session.look : null,
})

/**
 * How the phone was held when a frame was taken.
 * @param {Direction[]} recent  oldest first
 * @param {number} t  when the frame was read
 * @returns {{ height: number, matrix: Matrix, rate: number } | null} `rate` is how fast it was moving,
 *   in degrees a second. Null when there is nothing to tell either by.
 */
export function heldAt(recent, t) {
  const at = t - FRAME_LAG_MS
  const near = recent.toSorted((a, b) => Math.abs(a.t - at) - Math.abs(b.t - at))[0]
  if (!near?.matrix || Math.abs(near.t - at) > PAIR_MS) return null
  // Not centered on it, as the readings after it may not have come yet.
  const stretch = recent.filter((r) => r.t <= near.t && near.t - r.t <= RATE_MS)
  const first = stretch[0]
  if (!first?.matrix || near.t - first.t < RATE_LEAST_MS) return null
  const rate = (angleBetween(first.matrix, near.matrix) * 1000) / (near.t - first.t)
  return { height: near.height, matrix: near.matrix, rate }
}

/**
 * The skyline in the middle of a frame.
 * @param {Frame} frame
 * @returns {number | Trouble} its row, or why there is none
 */
function middleRow({ skyline: { rows }, width, height }) {
  const middle = Math.floor(width / 2)
  const told = rows.slice(middle - MIDDLE, middle + MIDDLE + 1).filter((row) => row !== null)
  const seen = told.filter((row) => row > 0 && row < height).sort((a, b) => a - b)
  if (seen.length) return seen[seen.length >> 1] ?? 0
  if (!told.length) return 'unclear'
  return (told[0] ?? 0) > 0 ? 'all-sky' : 'no-sky'
}

/**
 * Use one camera frame, or say why not.
 * @param {TraceSession} was
 * @param {Frame} frame
 * @returns {TraceSession}
 */
function framed(was, frame) {
  if (!wantsFrames(was)) return was
  const { t, width, height, angle, skyline } = frame
  const { why, rows } = skyline
  const darks = why === 'dark' ? was.darks + 1 : 0
  if (darks >= MAX_DARKS) {
    const notice = 'Too dark to find the skyline. Mark the treetops yourself.'
    return { ...toAiming(was, 'mark'), notice, noticeAt: t }
  }
  const measuringSince = was.measuringSince ?? t
  const session = {
    ...was,
    darks,
    measuringSince,
    stuck: was.step === 'measure' && t - measuringSince >= MEASURE_MS,
    notice: t - was.noticeAt > NOTICE_MS ? '' : was.notice,
    // Bare rows are only right for the frame they came from. Directions stay right.
    look: was.step === 'measure' ? null : was.look,
  }
  if (why === 'dark') return session
  if (why === 'glare') return { ...session, trouble: 'glare' }
  const held = heldAt(was.recent, t)
  if (!held) return session
  if (held.rate > MAX_SWEEP_RATE) return { ...session, trouble: 'fast' }

  const middle = middleRow(frame)
  const shape = { width, height, angle }
  if (was.step === 'measure') {
    const look = { ...shape, rows, aims: null }
    if (typeof middle === 'string') return { ...session, look, trouble: middle }
    const tilts = [...was.tilts.filter((tilt) => t - tilt.t <= TILTS_MS), { t, height: held.height, row: middle }]
    const fit = tilts.length >= MIN_TILTS ? fitFocal(tilts, height) : null
    if (!fit || fit.range < FOCAL_MIN_RANGE) return { ...session, look, tilts, trouble: '' }
    if (fit.spread > FOCAL_MAX_SPREAD) return { ...session, look, tilts, trouble: 'unsteady' }
    return { ...toAiming(session, 'sweep'), focal: fit.focal }
  }

  const focal = was.focal ?? 0
  const matrix = frameMatrix(held.matrix, angle)
  const samples = skylineSamples(rows, matrix, focal, { width, height })
  const aims = rows.map((row, column) => {
    if (row === null || row <= 0 || row >= height) return null
    const { heading: az, height: alt } = pixelAim(matrix, focal, column + 0.5, row, width, height)
    return az === null ? null : { az, alt }
  })
  return {
    ...session,
    look: { ...shape, rows, aims },
    trouble: samples.length || typeof middle === 'number' ? '' : middle,
    found: samples.length ? addSamples(was.found, samples) : was.found,
  }
}

/**
 * @param {TraceSession} session
 * @returns {Pick<Traced, 'points' | 'made'>}
 */
function outcome(session) {
  const made = howMade(session)
  return { points: tracedPoints(session), ...(made.swept && { made }) }
}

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
  const result = { ...outcome(session), compassNorth: /** @type {const} */ (true), noCheck: whyNothing(session.site, date) }
  return { ...session, step: 'done', result }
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
  // A saved line keeps every point. Only one just traced is thinned.
  const points = shiftPoints(session.line ?? tracedPoints(session), shift)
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
  /** The way of tracing on show, or that finding north goes back to. */
  const way = step === 'find-north' ? resume : step
  const tracing = way === 'check-north' || !isTracing(way) ? null : way
  const checking = step === 'check-north' || (step === 'find-north' && resume === 'check-north')
  switch (event.type) {
    case 'start':
      return step === 'intro' ? { ...session, step: 'find-north' } : session
    case 'aim':
      return step === 'intro' || step === 'done' ? session : aimed(session, event.aim)
    case 'frame':
      return framed(session, event.frame)
    case 'by-hand':
      return tracing ? toAiming({ ...session, paused: false }, 'mark') : session
    case 'by-sweep':
      return tracing === 'mark' ? toAiming({ ...session, paused: false, notice: '' }, session.focal ? 'sweep' : 'measure') : session
    case 'measure-again':
      return tracing === 'measure' ? toAiming(session, 'measure') : session
    case 'pause':
      return step === 'sweep' ? { ...session, paused: true, run: session.run + 1, notice: '', trouble: '' } : session
    case 'resume':
      return step === 'sweep' ? { ...session, paused: false, run: session.run + 1, notice: '' } : session
    case 'mark': {
      if (step !== 'mark' && step !== 'sweep') return session
      const noticeAt = session.recent.at(-1)?.t ?? 0
      const steady = markable(session.recent)
      if (typeof steady === 'string') return { ...session, notice: steady, noticeAt }
      const { heading: az, height: alt } = steady
      const marks = [...session.marks, { az, alt, t: noticeAt, run: session.run }]
      // While a sweep runs it may find something before the next mark, so that one stands alone.
      const run = session.run + (step === 'sweep' && !session.paused ? 1 : 0)
      return { ...session, marks, run, notice: `Marked ${describeDirection(az, alt)}.`, noticeAt }
    }
    case 'undo': {
      if (!tracing || !session.marks.length) return session
      const noticeAt = session.recent.at(-1)?.t ?? 0
      return { ...session, marks: session.marks.slice(0, -1), notice: 'Took back the last mark.', noticeAt }
    }
    case 'finish':
      if (!tracing || !canFinish(session)) return session
      if (traceGaps(session).length) return { ...session, step: 'gaps', resume: tracing }
      return toCheck(session, event.date)
    case 'keep-going':
      return step === 'gaps' ? toAiming({ ...session, paused: false }, resume) : session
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
      return { ...session, step: 'done', result: { ...outcome(session), points, shift, checkedOn: name } }
    }
    case 'skip':
      // A saved line has nothing to skip to: leaving the check keeps it as it is.
      if (!checking || session.line) return session
      return { ...session, step: 'done', result: { ...outcome(session), compassNorth: true } }
  }
}
