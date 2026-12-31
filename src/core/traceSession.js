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
  FOCAL_TRIPOD_RANGE,
  addSamples,
  closeFound,
  cutSamples,
  fitFocal,
  fitFocalAcross,
  frameMatrix,
  nothingFound,
  pixelAim,
  skylineSamples,
  sweepLine,
  thinLine,
  unjoinedGaps,
  unmarkedLine,
} from './sweep.js'
import {
  MIN_TAPS,
  SWEEP_DRIFT,
  angleBetween,
  cameraDirection,
  closeSweep,
  coverageGaps,
  isLargeShift,
  shiftBetween,
  shiftPoints,
  steadyAim,
  tapsToPoints,
  turnBetween,
  turnMatrix,
  wrap360,
} from './trace.js'
import { SPOT_MS, addLevel, beginTripod, followTurn, roomIn } from './tripod.js'

/** @typedef {import('./horizon.js').HorizonPoint} HorizonPoint */
/** @typedef {import('./sky.js').Site} Site */
/** @typedef {import('./trace.js').Matrix} Matrix */
/** @typedef {import('./skyline.js').Skyline} Skyline */
/** @typedef {import('./sweep.js').Found} Found */
/** @typedef {import('./sweep.js').Mark} Mark */
/** @typedef {import('./sweep.js').Sample} Sample */
/** @typedef {{ t: number, heading: number | null, height: number, matrix?: Matrix, north: 'known' | 'hold-flat' | 'none' }} Reading  heading and matrix are from the phone's own north */
/** @typedef {{ t: number, heading: number | null, height: number, matrix?: Matrix }} Direction  heading and matrix are from true north */
/** @typedef {{ width: number, height: number, angle: number }} FrameShape  in pixels, and `screen.orientation.angle` */
/** @typedef {FrameShape & { t: number, skyline: Skyline }} Frame  t is when it was read, by the same clock as the readings */
/**
 * What was last seen in the picture, to draw over it.
 * @typedef {FrameShape & { rows: (number | null)[], aims: (HorizonPoint | null)[] | null }} Look
 *   `aims` has the direction of each row from true north, once the field of view is known
 */
/** A skyline whose directions aren't known yet. @typedef {FrameShape & { t: number, matrix: Matrix, rows: (number | null)[] }} EarlyFrame  `matrix` is the phone's, from true north */
/** What keeps a frame from being used. @typedef {'' | 'fast' | 'glare' | 'unclear' | 'all-sky' | 'no-sky' | 'unsteady'} Trouble */
/** The steps that point the phone at the skyline. @typedef {'sweep' | 'mark'} Tracing */
/** The steps that aim a phone on a tripod, before it sweeps. @typedef {'clamp' | 'level' | 'tilt' | 'point-north'} Setting */
/** Every step that points the phone and needs north. @typedef {Tracing | Setting | 'close' | 'check-north'} Aiming */
/** Trees the locked head left out of the picture. @typedef {{ side: 'above' | 'below', az: number }} CutOff  az is the middle of the widest stretch */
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
 * @property {number} [drift]  degrees the compass drifted over a sweep on a tripod, taken out of the line
 */
/**
 * What a check of north would do, before it is accepted.
 * @typedef {{ name: string, kind: 'moon' | 'star', shift: Shift, large: boolean, points: HorizonPoint[] }} Proposal
 */
/**
 * @typedef {object} TraceSession
 * @property {'intro' | 'find-north' | Aiming | 'cut-off' | 'gaps' | 'done'} step
 * @property {Site} site
 * @property {HorizonPoint[] | null} line  a saved tree line whose north is being checked. Null in a trace.
 * @property {number} declination  degrees
 * @property {Direction[]} recent  the latest readings, oldest first
 * @property {Reading['north'] | null} north  null until a reading comes
 * @property {import('./tripod.js').Tripod | null} tripod  null when it is held in the hand
 * @property {Aiming} resume  where finding north, or going back from the gaps, leads
 * @property {Mark[]} marks  in the order they were made
 * @property {number} run  given to each mark. It goes up whenever a sweep may have found something since.
 * @property {string} notice  what the last tap did, or why it did nothing
 * @property {number} noticeAt  when that was, by the readings' clock
 * @property {(import('./sweep.js').TiltSample & { t: number, heading: number | null })[]} tilts  while measuring
 * @property {number | null} measuringSince  the time of the first frame
 * @property {boolean} stuck  whether measuring on a tripod has gone on too long
 * @property {number | null} focal  in pixels of a frame, once measured
 * @property {EarlyFrame[]} early  what a sweep by hand saw before the field of view was measured, oldest first
 * @property {{ focal: number, t: number } | null} guess  the last try at measuring it, and when
 * @property {Found} found  what the sweep saw, from true north
 * @property {boolean} paused
 * @property {number} darks  dark frames in a row
 * @property {Trouble} trouble
 * @property {Trouble} told  the trouble to speak of, which stays long enough to read
 * @property {number} toldAt  when it last changed
 * @property {number} troubleAt  when `trouble` became what it is, by the frames' clock
 * @property {Look | null} look
 * @property {string | null} target  the id of what north is being checked on
 * @property {Proposal | null} proposal
 * @property {Traced | null} result  once done
 */
/**
 * `aim` with null is the sensors stopping, as when the app is left.
 * @typedef {{ type: 'start', tripod?: boolean }
 *   | { type: 'mark' | 'undo' | 'keep-going' | 'back' | 'retry' | 'accept' | 'skip' }
 *   | { type: 'by-hand' | 'by-sweep' | 'measure-again' | 'pause' | 'resume' }
 *   | { type: 'next' | 'next-round' | 'trace-again' | 'start-over' }
 *   | { type: 'aim', aim: Reading | null }
 *   | { type: 'frame', frame: Frame }
 *   | { type: 'finish' | 'finish-anyway' | 'check' | 'close' | 'keep-drift', date: Date }
 *   | { type: 'choose', id: string }} TraceEvent
 */

// What a real phone may prove wrong about a sweep is here, together. None of it has been tried on one,
// except where it says so.

/**
 * How much older a picture is than the sensor reading taken as it is read, in milliseconds. It comes
 * from one iPhone: in three traces, neighboring pictures agreed best at 25 to 45. Another phone may
 * differ, so check it against a recording from one.
 */
export const FRAME_LAG_MS = 35
/**
 * The fastest turn or tilt that a frame is used at, in degrees a second. In three real traces, heights
 * found at 10 to 15 were 0.4° out at the median, and those from slower 0.2 to 0.4°.
 */
export const MAX_SWEEP_RATE = 15
/** How long a stretch of readings that speed is measured over, in milliseconds. */
const RATE_MS = 300
/** The least of one that says anything. */
const RATE_LEAST_MS = 100
/** A frame with no reading this close to it, in milliseconds, isn't used. */
const PAIR_MS = 100
/** Measuring on a tripod gives up after this long, in milliseconds. The head must first be turned to the tallest trees. */
export const TRIPOD_MEASURE_MS = 60_000
/** And uses only what it saw in this long, so that a bad start doesn't spoil it. */
const TRIPOD_TILTS_MS = 20_000
/**
 * Tilts seen this far from where it points now don't count, in degrees, nor any seen while
 * it turned faster than the rate below, in degrees a second. Turning over trees that slope mixes one
 * treetop with another. With 4° and no rate, that put the field of view 3% out.
 */
const SAME_SPOT_DEG = 2
const TURNING_RATE = 1.5
/** The fewest frames that measure it. */
const MIN_TILTS = 8
/**
 * What a picture is taken to see until it is measured, as a share of its longer side: 70°, as an iPhone
 * does. Phones differ by some 15%, so only what is within `EARLY_MIDDLE` of the middle, as a share of
 * the picture's height, is used until then.
 */
const TYPICAL_FOCAL = 0.72
const EARLY_MIDDLE = 0.25
/** The most frames kept until then: two minutes of them. */
export const EARLY_FRAMES = 600
/**
 * It is measured from the latest of them that are each this far from the next, in degrees, since those
 * from a phone held still say nothing. The most and the fewest used, and how often it is tried, in
 * milliseconds.
 */
const FIT_APART = 1
const FIT_FRAMES = 150
const FIT_LEAST = 15
const FIT_MS = 2000
/**
 * It is measured once one 8% off would fit this much worse, and two tries in a row are this close, as
 * a share. In three real traces, all that passed the first were within 5% of the truth.
 */
const FIT_RISE = 0.2
const FIT_AGREE = 0.03
/**
 * What is wrong is said once it has lasted this long, in milliseconds. A jolt of the hand costs a frame
 * or two, which the next make up for. It stays on show at least as long, to be read, and goes once it
 * has been over for a while.
 */
const TOLD_MS = 1000
const OVER_MS = 500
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
/** How long a phone must lie flat to find north again, in milliseconds. */
const RELEARN_MS = 2000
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
  tripod: null,
  declination: declination(site, date).deg,
  recent: [],
  north: null,
  resume: 'sweep',
  marks: [],
  run: 0,
  notice: '',
  noticeAt: 0,
  tilts: [],
  measuringSince: null,
  stuck: false,
  focal: null,
  early: [],
  guess: null,
  found: nothingFound(),
  paused: false,
  darks: 0,
  trouble: '',
  told: '',
  toldAt: -Infinity,
  troubleAt: -Infinity,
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
 * @param {TraceSession} session
 * @returns {CutOff | null} trees that a locked head left above or below the picture, and nothing since
 *   has found. Those above come first.
 */
export function cutOff(session) {
  if (!session.tripod) return null
  const missing = unjoinedGaps(coverageGaps(wholeLine(session), 1.5), session.marks)
  const within = (/** @type {number} */ az) =>
    missing.some(({ from, to }) => wrap360(az - from) < (wrap360(to - from) || 360))
  const cut = sweepLine(session.tripod.cut.flat()).filter(({ az }) => within(az))
  for (const side of /** @type {const} */ (['above', 'below'])) {
    const degrees = cut.filter(({ alt }) => alt > 45 === (side === 'above')).map(({ az }) => az)
    /** @type {number[][]} */
    const stretches = []
    for (const az of degrees) {
      const last = stretches.at(-1)
      if (last && az - (last.at(-1) ?? az) <= 3) last.push(az)
      else stretches.push([az])
    }
    // One that crosses north was cut in two.
    const [first, end] = [stretches[0], stretches.at(-1)]
    if (first && end && first !== end && wrap360((first[0] ?? 0) - (end.at(-1) ?? 0)) <= 3) {
      stretches.splice(-1)
      stretches[0] = [...end, ...first]
    }
    const widest = stretches.sort((a, b) => b.length - a.length)[0]
    if (widest) return { side, az: widest[widest.length >> 1] ?? 0 }
  }
  return null
}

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
 * @returns {number} how much of the tilt a tripod needs has been seen, 0 to 1
 */
export function measureProgress({ tilts }) {
  const heights = tilts.map(({ height }) => height)
  return tilts.length ? Math.min(1, (Math.max(...heights) - Math.min(...heights)) / FOCAL_TRIPOD_RANGE) : 0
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

/** @param {number} drift  degrees, either way */
export const describeDrift = (drift) =>
  `The compass drifted ${whole(Math.abs(drift))}° during the sweep. It has been spread back over the turn.`

/**
 * @param {Traced} traced
 * @returns {string} what to say once it is saved
 */
export function describeTraced({ points, made, shift, checkedOn, noCheck, drift }) {
  const hand = made?.byHand ? `, ${made.byHand} ${made.byHand === 1 ? 'point' : 'points'} by hand` : ''
  const how = made ? `${made.swept}° of the skyline automatically${hand}` : `with ${points.length} points`
  const start = `Traced ${how}, and ready to use.${drift ? ` ${describeDrift(drift)}` : ''}`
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
const isTracing = (step) => step === 'sweep' || step === 'mark'

/**
 * @param {TraceSession['step']} step
 * @returns {step is Exclude<Aiming, 'check-north'>} whether it traces, or gets a tripod ready to
 */
const isAiming = (step) =>
  isTracing(step) || step === 'clamp' || step === 'level' || step === 'tilt' || step === 'point-north' || step === 'close'

/**
 * @param {TraceSession} session
 * @returns {boolean} whether the skyline is being looked for
 */
export const isLooking = ({ step, tripod }) =>
  step === 'sweep' || step === 'tilt' || (step === 'close' && tripod?.way === 'sweep')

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
  isLooking(session) && !session.paused && !session.stuck && !session.tripod?.moved && !mustRaise(session)

/** @type {Record<Trouble, string>} */
const TROUBLE = {
  '': '',
  fast: 'Slow down.',
  glare: 'Keep the sun out of the picture.',
  unclear: 'It can’t make out the skyline here. Keep turning, or put the crosshair on it and choose Mark.',
  'all-sky': 'Tilt down to the treetops.',
  'no-sky': 'Tilt up to the treetops.',
  unsteady: 'Keep the same edge in the middle, and tilt more slowly.',
}

/**
 * @param {TraceSession} session
 * @param {'' | 'partly' | 'whole'} [round]  whether the line goes all the way round, or does but for
 *   small gaps
 * @returns {string} what to do now, while the app looks for the skyline
 */
export function describeSweep(session, round = '') {
  const { told, notice, paused } = session
  if (notice) return notice
  if (paused) return 'Paused. To fix a wrong stretch, mark along the true line. To go on, choose Resume.'
  if (TROUBLE[told]) return TROUBLE[told]
  if (round === 'whole') return 'That is all the way round. Choose Finish.'
  if (round === 'partly') return 'All the way round, but for the hatched parts. Go over those again, or choose Finish.'
  return 'Turn slowly, keeping the skyline near the middle line.'
}

/** What only the person holding the phone can put right. @type {readonly Trouble[]} */
const URGENT = ['fast', 'glare', 'all-sky', 'no-sky']

/**
 * @param {TraceSession} session
 * @returns {string} what must change now for a sweep by hand to go on, in a few words to be shown large,
 *   or ''
 */
export const describeUrgent = (session) =>
  isLooking(session) && !session.tripod && !session.paused && !session.notice && URGENT.includes(session.told) ? TROUBLE[session.told] : ''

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
  /** Once a tripod sweep has been closed, what the compass had drifted by then is taken off as well. */
  const correction = session.declination - (session.tripod?.drift ?? 0)
  /** @type {Direction[]} */
  let recent = []
  if (aim && known) {
    const { t, heading, height, matrix } = aim
    const direction = {
      t,
      heading: heading === null ? null : toTrue(heading, correction),
      height,
      // The same correction, for the rest of the picture.
      ...(matrix && { matrix: turnMatrix(matrix, correction) }),
    }
    recent = [...session.recent.filter((r) => t - r.t <= RECENT_MS), direction]
  }
  const next = { ...session, north, recent }
  if (session.tripod) return aimedOnTripod(next, session.tripod, aim)
  if (session.step === 'find-north') return known ? toAiming(next, session.resume) : next
  return known ? next : lostNorth(next)
}

/**
 * @param {TraceSession} session  with north no longer known
 * @returns {TraceSession}
 */
function lostNorth(session) {
  if (isAiming(session.step)) return toAiming(session, session.step)
  // Lists and questions on show don't need north, so they stay until they are answered.
  return session.step === 'check-north' && session.target && !session.proposal ? toAiming(session, 'check-north') : session
}

/**
 * What a reading does beyond being kept, with the phone on a tripod.
 * @param {TraceSession} session  with the reading in it
 * @param {import('./tripod.js').Tripod} was
 * @param {Reading | null} aim
 * @returns {TraceSession}
 */
function aimedOnTripod(session, was, aim) {
  const { step, resume, recent, north } = session
  const known = north === 'known'
  if (step === 'find-north') {
    // One that must lie flat to find north can't do it in a clamp. It is lost for this sweep.
    const lost = was.lost || (north === 'hold-flat' && resume !== 'clamp' && resume !== 'check-north')
    const flat = known && aim && aim.height < RAISED_DEG ? (was.flatSince ?? aim.t) : null
    const relearned = !was.relearn || (flat !== null && !!aim && aim.t - flat >= RELEARN_MS)
    const tripod = { ...was, lost, flatSince: flat, mustLieFlat: was.mustLieFlat || north === 'hold-flat' }
    if (!known || lost || !relearned) return { ...session, tripod }
    return toAiming({ ...session, tripod: { ...tripod, relearn: false } }, resume)
  }
  // A question on show is answered first.
  if (!known) return step === 'close' && was.moved !== null ? session : lostNorth(session)
  if (step === 'level') return { ...session, tripod: { ...was, levels: addLevel(was.levels, recent) } }
  if (step !== 'sweep' && step !== 'mark' && step !== 'close') return session
  const { tripod, back } = followTurn(was, recent.at(-1)?.heading ?? null)
  return { ...session, tripod, step: back && !session.paused ? 'close' : step }
}

/** What starts afresh whenever the phone is pointed at the skyline again. */
const FRESH = {
  tilts: [],
  measuringSince: null,
  stuck: false,
  darks: 0,
  trouble: /** @type {const} */ (''),
  told: /** @type {const} */ (''),
  toldAt: -Infinity,
  troubleAt: -Infinity,
}

/**
 * @param {TraceSession} session
 * @param {Aiming} step
 * @returns {TraceSession}
 */
const toAiming = (session, step) => ({
  ...session,
  ...FRESH,
  run: session.run + 1,
  step: session.north === 'known' ? step : 'find-north',
  resume: step,
  // Its directions still hold after a break. The bare rows of a frame don't.
  look: (step === 'sweep' || step === 'close') && session.look?.aims ? session.look : null,
})

/**
 * How the phone was held when a frame was taken.
 * @param {Direction[]} recent  oldest first
 * @param {number} t  when the frame was read
 * @returns {{ height: number, matrix: Matrix, rate: number, turning: boolean } | null} `rate` is how fast
 *   it was moving, in degrees a second, and `turning` whether that was more round than up or down. Null
 *   when there is nothing to tell either by.
 */
export function heldAt(recent, t) {
  const at = t - FRAME_LAG_MS
  const near = recent.toSorted((a, b) => Math.abs(a.t - at) - Math.abs(b.t - at))[0]
  if (!near?.matrix || Math.abs(near.t - at) > PAIR_MS) return null
  // Not centered on it, as the readings after it may not have come yet.
  const stretch = recent.filter((r) => r.t <= near.t && near.t - r.t <= RATE_MS)
  const first = stretch[0]
  if (!first?.matrix || near.t - first.t < RATE_LEAST_MS) return null
  const each = 1000 / (near.t - first.t)
  const rate = angleBetween(first.matrix, near.matrix) * each
  const round = Math.abs(turnBetween(near.heading ?? 0, first.heading ?? 0)) * each
  const turning = round > TURNING_RATE && round > Math.abs(near.height - first.height) * each
  return { height: near.height, matrix: near.matrix, rate, turning }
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
 * What one frame saw near the middle, by a field of view that may be some way off.
 * @param {EarlyFrame} frame
 * @returns {Sample[]}
 */
function roughly(frame) {
  const { rows, height } = frame
  const middling = rows.map((row) => (row !== null && Math.abs(row - height / 2) <= EARLY_MIDDLE * height ? row : null))
  return placed({ ...frame, rows: middling }, typicalFocal(frame))
}

/** @param {{ width: number, height: number }} shape */
const typicalFocal = ({ width, height }) => TYPICAL_FOCAL * Math.max(width, height)

/**
 * @param {EarlyFrame} frame
 * @param {number} focal
 * @returns {Sample[]}
 */
const placed = ({ t, matrix, rows, width, height, angle }, focal) =>
  skylineSamples(rows, frameMatrix(matrix, angle), focal, { width, height }).map((point) => ({ ...point, t }))

/**
 * Measure the field of view from what a sweep by hand has seen so far, if it is time to.
 * @param {TraceSession} session  one with this frame in `early`
 * @param {EarlyFrame} frame
 * @returns {TraceSession} once it is measured, with every frame placed again by it
 */
function measured(session, { t, width, height, angle }) {
  const { early, guess } = session
  if (guess && t - guess.t < FIT_MS) return session
  // Turning the screen changes a picture's shape.
  const alike = early.filter((one) => one.width === width && one.height === height && one.angle === angle)
  /** @type {EarlyFrame[]} */
  const apart = []
  for (const one of alike.toReversed()) {
    const last = apart.at(-1)
    if (!last || angleBetween(last.matrix, one.matrix) >= FIT_APART) apart.push(one)
    if (apart.length === FIT_FRAMES) break
  }
  if (apart.length < FIT_LEAST) return { ...session, guess: { focal: 0, t } }
  const frames = apart.map(({ matrix, rows }) => ({ matrix: frameMatrix(matrix, angle), rows }))
  const fit = fitFocalAcross(frames, { width, height })
  if (!fit || fit.rise < FIT_RISE) return { ...session, guess: { focal: 0, t } }
  if (!guess || Math.abs(guess.focal / fit.focal - 1) > FIT_AGREE) return { ...session, guess: { focal: fit.focal, t } }
  // Older than the oldest kept, it stays as it was placed.
  const before = session.found.flat().filter((sample) => sample.t < (early[0]?.t ?? 0))
  const again = early.flatMap((one) => placed(one, fit.focal))
  return { ...session, focal: fit.focal, guess: null, early: [], found: addSamples(nothingFound(), [...before, ...again]) }
}

/**
 * Use one camera frame, or say why not.
 * @param {TraceSession} was
 * @param {Frame} frame
 * @returns {TraceSession}
 */
function framed(was, frame) {
  if (!wantsFrames(was)) return was
  const session = used(was, frame)
  if (session.step !== was.step) return session
  const { trouble, told } = session
  const troubleAt = trouble === was.trouble ? session.troubleAt : frame.t
  const lasted = frame.t - troubleAt >= (trouble ? TOLD_MS : OVER_MS)
  if (trouble === told || !lasted || frame.t - session.toldAt < TOLD_MS) return { ...session, troubleAt }
  return { ...session, troubleAt, told: trouble, toldAt: frame.t }
}

/**
 * @param {TraceSession} was  one that wants frames
 * @param {Frame} frame
 * @returns {TraceSession}
 */
function used(was, frame) {
  const { t, width, height, angle, skyline } = frame
  const { why, rows } = skyline
  const measuring = was.step === 'tilt' && was.focal === null
  const darks = why === 'dark' ? was.darks + 1 : 0
  if (darks >= MAX_DARKS) {
    const notice = 'Too dark to find the skyline. Mark the treetops yourself.'
    return { ...toHand(was), notice, noticeAt: t }
  }
  const measuringSince = was.measuringSince ?? t
  const session = {
    ...was,
    darks,
    measuringSince,
    stuck: measuring && t - measuringSince >= TRIPOD_MEASURE_MS,
    notice: t - was.noticeAt > NOTICE_MS ? '' : was.notice,
    // Bare rows are only right for the frame they came from. Directions stay right.
    look: measuring ? null : was.look,
  }
  if (why === 'dark') return session
  if (why === 'glare') return { ...session, trouble: 'glare' }
  const held = heldAt(was.recent, t)
  if (!held) return session
  if (held.rate > MAX_SWEEP_RATE) return { ...session, trouble: 'fast' }

  const middle = middleRow(frame)
  const shape = { width, height, angle }
  if (measuring) {
    const look = { ...shape, rows, aims: null }
    if (typeof middle === 'string') return { ...session, look, trouble: middle }
    const { heading } = cameraDirection(held.matrix)
    const same = (/** @type {number | null} */ other) =>
      heading !== null && other !== null && Math.abs(turnBetween(heading, other)) <= SAME_SPOT_DEG
    const kept = was.tilts.filter((tilt) => t - tilt.t <= TRIPOD_TILTS_MS && same(tilt.heading))
    const tilts = held.turning ? kept : [...kept, { t, height: held.height, row: middle, heading }]
    const fit = tilts.length >= MIN_TILTS ? fitFocal(tilts, height) : null
    if (!fit || fit.range < FOCAL_TRIPOD_RANGE) return { ...session, look, tilts, trouble: '' }
    if (fit.spread > FOCAL_MAX_SPREAD) return { ...session, look, tilts, trouble: 'unsteady' }
    return { ...toAiming(session, 'tilt'), focal: fit.focal }
  }

  const focal = was.focal ?? typicalFocal(shape)
  const matrix = frameMatrix(held.matrix, angle)
  const aims = rows.map((row, column) => {
    if (row === null || row <= 0 || row >= height) return null
    const { heading: az, height: alt } = pixelAim(matrix, focal, column + 0.5, row, width, height)
    return az === null ? null : { az, alt }
  })
  const look = { ...shape, rows, aims }
  const trouble = typeof middle === 'string' ? middle : ''
  if (was.step === 'tilt' && was.tripod) {
    const room = trouble ? null : roomIn(matrix, focal, Number(middle), { width, height })
    return { ...session, look, trouble, tripod: { ...was.tripod, room } }
  }
  if (was.focal === null && !was.tripod) {
    const one = { ...shape, t, matrix: held.matrix, rows }
    const samples = roughly(one)
    const early = [...was.early, one].slice(-EARLY_FRAMES)
    const found = samples.length ? addSamples(was.found, samples) : was.found
    return measured({ ...session, look, early, found, trouble: samples.length ? '' : trouble }, one)
  }
  const of = was.tripod && { round: was.tripod.round, tilt: held.height }
  const timed = (/** @type {HorizonPoint[]} */ points) => points.map((point) => ({ ...point, t, ...(of && { of }) }))
  const samples = timed(skylineSamples(rows, matrix, focal, { width, height }))
  const cut = was.tripod ? timed(cutSamples(rows, matrix, focal, { width, height })) : []
  return {
    ...session,
    look,
    ...(was.tripod && cut.length && { tripod: { ...was.tripod, cut: addSamples(was.tripod.cut, cut) } }),
    trouble: samples.length ? '' : trouble,
    found: samples.length ? addSamples(was.found, samples) : was.found,
  }
}

/**
 * @param {TraceSession} session
 * @returns {Pick<Traced, 'points' | 'made' | 'drift'>}
 */
function outcome(session) {
  const made = howMade(session)
  const drift = session.tripod?.drift
  return { points: tracedPoints(session), ...(made.swept && { made }), ...(drift && { drift }) }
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
 * To marking by hand. On a tripod that still isn't pointed anywhere, that comes after.
 * @param {TraceSession} session
 * @returns {TraceSession}
 */
function toHand(session) {
  const { tripod, step } = session
  if (!tripod) return toAiming({ ...session, paused: false }, 'mark')
  const next = step === 'tilt' || (step === 'find-north' && session.resume === 'tilt') ? 'point-north' : 'mark'
  return toAiming({ ...session, paused: false, tripod: { ...tripod, way: 'mark' } }, next)
}

/**
 * On from tracing: to what the line still lacks, or past it.
 * @param {TraceSession} session  with enough for a line
 * @param {Tracing} way  where going on would lead
 * @param {Date} date
 * @returns {TraceSession}
 */
function toEnd(session, way, date) {
  if (cutOff(session)) return { ...session, step: 'cut-off', resume: way, notice: '' }
  return traceGaps(session).length ? { ...session, step: 'gaps', resume: way } : toCheck(session, date)
}

/**
 * Back on the spot where a tripod sweep began. How far its heading has moved is the compass's drift.
 * @param {TraceSession} session
 * @param {Date} date
 * @param {boolean} [keep]  leave a large one in
 * @returns {TraceSession}
 */
function closed(session, date, keep = false) {
  const { tripod, found, marks, step } = session
  if (step !== 'close' || !tripod?.start || (tripod.moved !== null) !== keep) return session
  const end = session.recent.at(-1)?.t ?? tripod.start.t
  const here = steadyAim(session.recent, SPOT_MS)
  const moved = keep ? tripod.moved : here && turnBetween(here.heading, tripod.start.heading)
  if (moved === null) return { ...session, notice: String(markable(session.recent)), noticeAt: end }
  if (!keep && Math.abs(moved) > SWEEP_DRIFT.most) return { ...session, tripod: { ...tripod, moved } }
  const taken = keep || Math.abs(moved) <= SWEEP_DRIFT.ignore ? 0 : moved
  const { t, heading } = tripod.start
  /** The next round's drift is counted from here, against a reading with this one's taken off. */
  const start = { t: end, heading: wrap360(keep ? heading + moved : heading) }
  const next = {
    ...session,
    tripod: { ...tripod, moved: null, start, turned: 0, away: false, drift: tripod.drift + taken },
  }
  const done = !taken
    ? next
    : {
        ...next,
        // Turned by what was just taken off, they would no longer agree with those to come.
        recent: [],
        found: closeFound(found, t, end, taken),
        marks: closeSweep(marks, t, end, taken),
        tripod: { ...next.tripod, cut: closeFound(tripod.cut, t, end, taken) },
      }
  if (canFinish(done)) return toEnd(done, tripod.way, date)
  return { ...toAiming(done, tripod.way), notice: 'That is too little for a tree line. Go round again.', noticeAt: end }
}

/**
 * On from a step that gets a tripod ready.
 * @param {TraceSession} session
 * @param {import('./tripod.js').Tripod} tripod
 * @returns {TraceSession}
 */
function nextSetting(session, tripod) {
  switch (session.step) {
    case 'clamp':
      return toAiming(session, 'level')
    case 'level':
      return toAiming(session, 'tilt')
    case 'tilt':
      return session.focal === null ? session : toAiming(session, 'point-north')
    case 'point-north': {
      const t = session.recent.at(-1)?.t ?? 0
      const here = steadyAim(session.recent, SPOT_MS)
      if (!here) return { ...session, notice: String(markable(session.recent)), noticeAt: t }
      // A second round goes back to the same spot, so what moved since the first shows up as drift.
      const start = tripod.start ?? { t, heading: here.heading }
      const last = here.heading
      return toAiming({ ...session, notice: '', tripod: { ...tripod, start, last, turned: 0, away: false } }, tripod.way)
    }
    default:
      return session
  }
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
 * A tripod trace from its first step, with nothing kept but the site.
 * @param {TraceSession} session
 * @param {boolean} relearn  whether the north the phone has now is no good
 * @returns {TraceSession}
 */
const startOver = ({ site, declination: deg, north, recent }, relearn) => ({
  ...beginTrace(site, new Date(0)),
  declination: deg,
  north,
  recent,
  step: 'find-north',
  resume: 'clamp',
  tripod: { ...beginTripod(), relearn, mustLieFlat: true },
})

/**
 * What an event does. One that doesn't belong to the step on show does nothing.
 * @param {TraceSession} session
 * @param {TraceEvent} event
 * @returns {TraceSession}
 */
export function traceStep(session, event) {
  const { step, resume, proposal, tripod } = session
  /** The way of tracing on show, or that finding north goes back to. */
  const way = step === 'find-north' ? resume : step
  const tracing = way === 'close' ? (tripod?.way ?? null) : isTracing(way) ? way : null
  const checking = step === 'check-north' || (step === 'find-north' && resume === 'check-north')
  switch (event.type) {
    case 'start':
      if (step !== 'intro') return session
      if (!event.tripod || session.line) return { ...session, step: 'find-north' }
      return { ...session, step: 'find-north', resume: 'clamp', tripod: beginTripod() }
    case 'aim':
      return step === 'intro' || step === 'done' ? session : aimed(session, event.aim)
    case 'frame':
      return framed(session, event.frame)
    case 'by-hand':
      return tracing || way === 'tilt' ? toHand(session) : session
    case 'by-sweep':
      if (tracing !== 'mark') return session
      return toAiming(
        { ...session, paused: false, notice: '', tripod: tripod && { ...tripod, way: 'sweep' } },
        session.focal || !tripod ? 'sweep' : 'tilt',
      )
    case 'measure-again':
      return way === 'tilt' ? toAiming(session, way) : session
    case 'pause':
      return step === 'sweep' ? { ...session, paused: true, run: session.run + 1, notice: '', trouble: '', told: '' } : session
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
      if (!tracing || !canFinish(session) || (step === 'close' && tripod?.moved)) return session
      return toEnd(session, tracing, event.date)
    case 'keep-going':
      if (step === 'close' && tripod) return toAiming({ ...session, tripod: { ...tripod, away: false } }, tripod.way)
      return step === 'gaps' ? toAiming({ ...session, paused: false }, resume) : session
    case 'finish-anyway':
      return step === 'gaps' || step === 'cut-off' ? toCheck(session, event.date) : session
    case 'next':
      return tripod ? nextSetting(session, tripod) : session
    case 'close':
      return closed(session, event.date)
    case 'keep-drift':
      return closed(session, event.date, true)
    case 'next-round': {
      const cut = cutOff(session)
      if (step !== 'cut-off' || !tripod || !cut) return session
      return toAiming({ ...session, paused: false, tripod: { ...tripod, way: 'sweep', round: tripod.round + 1, toward: cut, room: null } }, 'tilt')
    }
    case 'trace-again':
      if (step !== 'close' || !tripod?.moved) return session
      // Its north came from lying flat, and has moved since. So it must lie flat again.
      if (tripod.mustLieFlat) return startOver(session, true)
      return toAiming(
        { ...session, found: nothingFound(), marks: [], tripod: { ...beginTripod(), levels: tripod.levels, way: tripod.way } },
        'point-north',
      )
    case 'start-over':
      return tripod?.lost ? startOver(session, false) : session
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
