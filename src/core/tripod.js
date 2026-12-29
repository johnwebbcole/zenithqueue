/**
 * A trace with the phone clamped to a tripod (D-46): what each step looks at, and what it says. The
 * steps themselves are in traceSession.js.
 *
 * None of this has been tried on a real phone or tripod.
 */
import { compassName } from './horizon.js'
import { nothingFound, pixelAim } from './sweep.js'
import { LEVEL_DEG, levelOf, meanAngle, turnBetween } from './trace.js'

/** @typedef {import('./trace.js').Matrix} Matrix */
/** @typedef {import('./traceSession.js').Direction} Direction */
/** @typedef {import('./traceSession.js').TraceSession} TraceSession */
/** Degrees of picture over and under the skyline, and how high its bottom edge looks. @typedef {{ over: number, under: number, bottom: number }} Room */
/**
 * What a trace on a tripod keeps besides the rest.
 * @typedef {object} Tripod
 * @property {'sweep' | 'mark'} way  how it traces, once it is set up
 * @property {number} round  0 for the first
 * @property {number[]} levels  headings where the phone stood level
 * @property {Room | null} room  in the last picture, while the tilt is set
 * @property {import('./traceSession.js').CutOff | null} toward  the trees a second round is for
 * @property {{ t: number, heading: number } | null} start  the spot the sweep began on. Its time moves
 *   on to the last time it was back there.
 * @property {number | null} last  the last heading
 * @property {number} turned  degrees turned in this round, right for positive
 * @property {boolean} away  whether it has left the spot since
 * @property {import('./sweep.js').Found} cut  where the skyline ran off the picture: 90 for above it,
 *   0 for below
 * @property {number} drift  degrees of the compass's drift already taken out, and off every reading
 * @property {number | null} moved  a drift too large to take out without asking
 * @property {boolean} mustLieFlat  whether this phone finds north only lying flat
 * @property {boolean} lost  whether it lost north where it can't lie flat
 * @property {boolean} relearn  whether it must lie flat before going on, though north is known
 * @property {number | null} flatSince
 */
/** @typedef {{ title: string, detail: string, figure: string, ready: boolean, next: string }} Guide  `next` is the button that leads on, or '' */

/** How long the phone must stand level for it to count, in milliseconds. */
const LEVEL_MS = 500
/** Level at two headings this far apart is level all round, in degrees. */
const QUARTER_DEG = 60
/** Pointing north: how close, in degrees, and for how long, in milliseconds. */
const NORTH_DEG = 2
export const SPOT_MS = 1000
/** How much of a turn a round is, short of the whole by what a compass may drift. */
const ROUND_DEG = 340
/** Back near the spot, and well away from it, in degrees. */
const BACK_DEG = 20
const AWAY_DEG = 35
/** The least picture there should be over the treetops, in degrees, and more than is any use. */
const ROOM = { least: 4, most: 15 }
/** A picture whose bottom edge looks higher than this misses low trees, in degrees. */
const LOW_DEG = 5

/** @returns {Tripod} */
export const beginTripod = () => ({
  way: 'sweep',
  round: 0,
  levels: [],
  room: null,
  toward: null,
  start: null,
  last: null,
  turned: 0,
  away: false,
  cut: nothingFound(),
  drift: 0,
  moved: null,
  mustLieFlat: false,
  lost: false,
  relearn: false,
  flatSince: null,
})

/**
 * The latest readings, if they go back far enough.
 * @param {Direction[]} recent  oldest first
 * @param {number} ms
 * @returns {Direction[]} none when they don't
 */
function lately(recent, ms) {
  const end = recent.at(-1)?.t ?? 0
  const latest = recent.filter(({ t }) => end - t <= ms)
  return end - (latest[0]?.t ?? end) >= ms * 0.9 ? latest : []
}

/**
 * How far the phone leans to one side, averaged so that the number can be read.
 * @param {Direction[]} recent
 * @returns {number | null} degrees from the nearest upright or sideways, positive to the right. Null
 *   when it lies flat.
 */
export function leanOf(recent) {
  const end = recent.at(-1)
  if (!end?.matrix || end.height < -45) return null
  const rolls = recent.flatMap(({ t, matrix }) => (matrix && end.t - t <= 300 ? (levelOf(matrix)?.roll ?? []) : []))
  return rolls.length ? rolls.reduce((sum, roll) => sum + roll, 0) / rolls.length : null
}

/**
 * @param {number[]} levels  headings where it stood level before
 * @param {Direction[]} recent
 * @returns {number[]} with this one, if it has stood level here long enough
 */
export function addLevel(levels, recent) {
  const latest = lately(recent, LEVEL_MS)
  const heading = latest.at(-1)?.heading ?? null
  const lean = leanOf(recent)
  if (heading === null || lean === null || Math.abs(lean) > LEVEL_DEG) return levels
  // One reading may be out. A phone still being straightened passes through level, and doesn't stay.
  if (latest.some(({ matrix }) => Math.abs((matrix && levelOf(matrix)?.roll) ?? 90) > 2 * LEVEL_DEG)) return levels
  return levels.some((other) => Math.abs(turnBetween(other, heading)) < 5) ? levels : [...levels, heading]
}

/** @param {number[]} levels */
export const isLevelRound = (levels) => levels.some((a) => levels.some((b) => Math.abs(turnBetween(a, b)) >= QUARTER_DEG))

/**
 * @param {Direction[]} recent
 * @param {number} heading
 * @returns {boolean} whether it has pointed there for long enough to be meant
 */
export function pointsAt(recent, heading) {
  const headings = lately(recent, SPOT_MS).flatMap((reading) => reading.heading ?? [])
  return (
    headings.length > 1 &&
    Math.abs(turnBetween(meanAngle(headings), heading)) <= NORTH_DEG &&
    headings.every((h) => Math.abs(turnBetween(h, heading)) <= 2 * NORTH_DEG)
  )
}

/**
 * @param {Tripod} tripod
 * @param {number | null} heading
 * @returns {{ tripod: Tripod, back: boolean }} `back` once it has gone round and is near the spot again
 */
export function followTurn(tripod, heading) {
  const { start, last } = tripod
  if (!start || heading === null) return { tripod, back: false }
  const turned = tripod.turned + turnBetween(heading, last ?? heading)
  const off = Math.abs(turnBetween(heading, start.heading))
  const back = tripod.away && off <= BACK_DEG && Math.abs(turned) >= ROUND_DEG
  return { tripod: { ...tripod, last: heading, turned, away: tripod.away || off >= AWAY_DEG }, back }
}

/**
 * @param {Matrix} matrix  the frame's, from `frameMatrix`
 * @param {number} focal
 * @param {number} row  of the skyline in the middle of the frame
 * @param {{ width: number, height: number }} frame
 * @returns {Room}
 */
export function roomIn(matrix, focal, row, { width, height }) {
  // From the middle of the picture, so that it holds past straight up too.
  const angle = (/** @type {number} */ y) => (Math.atan((height / 2 - y) / focal) * 180) / Math.PI
  return {
    over: angle(0) - angle(row),
    under: angle(row) - angle(height),
    bottom: pixelAim(matrix, focal, width / 2, height, width, height).height,
  }
}

/** @param {number} deg */
const whole = (deg) => Math.round(deg) || 0
/** @param {number} deg  right for positive */
const turnWords = (deg) => `Turn ${deg < 0 ? 'left' : 'right'} ${Math.max(1, whole(Math.abs(deg)))}°`

/** @param {number} lean  right for positive */
const leanWords = (lean) => `Leans ${Math.abs(lean).toFixed(1)}° ${lean > 0 ? 'right' : 'left'}`

/**
 * How far to turn, for the arrow, in the steps that ask for it.
 * @param {TraceSession} session
 * @returns {number | null} degrees, right for positive
 */
export function turnWanted({ step, tripod, recent }) {
  const heading = recent.at(-1)?.heading ?? null
  if (!tripod || heading === null) return null
  if (step === 'point-north') return turnBetween(tripod.start?.heading ?? 0, heading)
  return step === 'tilt' && tripod.toward ? turnBetween(tripod.toward.az, heading) : null
}

/** @type {Partial<Record<import('./traceSession.js').Trouble, [title: string, detail: string]>>} */
const SWEEP_TROUBLE = {
  fast: ['Slow down', 'It adds nothing until you do.'],
  glare: ['Too much sun', 'Keep turning. Trace this part when the sun has moved.'],
  unclear: ['Keep turning', 'It can’t make out the skyline here.'],
  'all-sky': ['Keep turning', 'The trees are below the picture here.'],
  'no-sky': ['Keep turning', 'The trees are above the picture here.'],
}
/** @type {Partial<Record<import('./traceSession.js').Trouble, string>>} */
const TILT_TROUBLE = {
  fast: 'More slowly.',
  glare: 'Keep the sun out of the picture.',
  unclear: 'It needs a clear edge in the middle: plain sky above, trees below.',
  'all-sky': 'Only sky. Tilt down until the treetops show.',
  'no-sky': 'No sky here. Tilt up until the treetops show.',
  unsteady: 'Keep the same edge in the middle, and tilt more slowly.',
}

/**
 * @param {TraceSession} session
 * @param {Tripod} tripod
 * @returns {Guide}
 */
function guideLevel({ recent }, { levels }) {
  const next = 'Go on anyway'
  const lean = leanOf(recent)
  if (lean === null) return { title: 'Clamp the phone upright', detail: 'Or on its side.', figure: '', ready: false, next }
  const level = Math.abs(lean) <= LEVEL_DEG
  const figure = level ? 'Level' : leanWords(lean)
  if (isLevelRound(levels)) return { title: 'It stays level', detail: 'The tripod is ready.', figure, ready: true, next: 'Next' }
  if (!levels.length) {
    return { title: 'Straighten the phone', detail: 'Turn it in its clamp until this says Level.', figure, ready: false, next }
  }
  const heading = recent.at(-1)?.heading ?? 0
  const turned = levels.every((other) => Math.abs(turnBetween(other, heading)) >= QUARTER_DEG)
  if (turned && !level) {
    return { title: 'Now level the legs', detail: 'Move the tripod’s legs, not the clamp.', figure, ready: false, next }
  }
  if (turned) return { title: 'Hold it there', detail: '', figure, ready: false, next }
  return { title: 'Turn the head 90°', detail: 'Either way. If the bubble moves, level the legs, not the clamp.', figure, ready: false, next }
}

/**
 * @param {TraceSession} session
 * @param {Tripod} tripod
 * @returns {Guide}
 */
function guideTilt(session, { room, toward }) {
  const { focal, trouble, recent } = session
  const { height } = recent.at(-1) ?? { height: 0 }
  const figure = `${whole(Math.abs(height))}° ${whole(height) < 0 ? 'down' : 'up'}`
  if (focal === null) {
    const detail = TILT_TROUBLE[trouble] ?? 'Then tilt the head slowly up and down, until the bar is full.'
    return { title: 'Face your tallest trees', detail, figure, ready: false, next: '' }
  }
  const next = 'Go on anyway'
  const turn = turnWanted(session)
  const below = toward?.side === 'below'
  if (toward && turn !== null && Math.abs(turn) > 10) {
    const detail = `Trees were ${toward.side} the picture there, in the ${compassName(toward.az)}.`
    return { title: 'Unlock the head and turn', detail, figure: turnWords(turn), ready: false, next }
  }
  if (trouble === 'all-sky' || (below && (!room || room.under < ROOM.least))) {
    return { title: 'Tilt down to the treetops', detail: 'Until they show in the picture.', figure, ready: false, next }
  }
  if (!room) {
    const unclear = trouble === 'no-sky' ? 'Until there is sky above them.' : 'It can’t make out the skyline here.'
    return { title: 'Tilt up to the treetops', detail: unclear, figure, ready: false, next }
  }
  const sky = `There is ${whole(room.over)}° of picture above the treetops.`
  if (room.over < ROOM.least) return { title: 'Tilt up a little', detail: sky, figure, ready: false, next }
  if (!below && !toward && room.over > ROOM.most && room.bottom > LOW_DEG) {
    return { title: 'Tilt down a little', detail: `${sky} Low trees may be cut off.`, figure, ready: false, next }
  }
  // A ball head can lean as it is tilted.
  const lean = leanOf(recent) ?? 0
  const detail = Math.abs(lean) > 2 * LEVEL_DEG ? `It ${leanWords(lean).toLowerCase()} now. Level it first.` : 'Leave the head free to turn.'
  return { title: 'Lock the tilt here', detail, figure, ready: true, next: 'Locked' }
}

/**
 * What to do now, in words to be read at arm's length.
 * @param {TraceSession} session  on a tripod
 * @returns {Guide}
 */
export function tripodGuide(session) {
  const { step, tripod, recent, trouble, paused } = session
  const none = { title: '', detail: '', figure: '', ready: false, next: '' }
  if (!tripod) return none
  switch (step) {
    case 'clamp':
      return {
        ...none,
        title: 'Clamp the phone',
        detail: 'Camera facing out, upright or on its side. Keep the app open.',
        ready: true,
        next: 'Clamped',
      }
    case 'level':
      return guideLevel(session, tripod)
    case 'tilt':
      return guideTilt(session, tripod)
    case 'point-north': {
      const { start } = tripod
      const target = start?.heading ?? 0
      if (pointsAt(recent, target)) {
        return {
          title: start ? 'Put the line on your spot' : 'Remember this spot',
          detail: start ? 'The upright line, on the same spot as before.' : 'Whatever the upright line is on. You come back to it at the end.',
          figure: start ? 'Near your spot' : 'Pointing north',
          ready: true,
          next: 'Start sweep',
        }
      }
      const turn = turnWanted(session)
      return {
        title: start ? 'Turn back to your spot' : 'Turn the head to north',
        detail: start ? '' : 'If it won’t settle, start here, and remember what the upright line is on.',
        figure: turn === null ? '' : Math.abs(turn) <= NORTH_DEG ? 'Hold it there' : turnWords(turn),
        ready: false,
        next: 'Start anyway',
      }
    }
    case 'sweep': {
      if (paused) {
        const detail = 'Unlock the tilt to put the crosshair on the true line, and mark along it. To go on, choose Resume.'
        return { ...none, title: 'Paused', detail }
      }
      const [title, detail] = SWEEP_TROUBLE[trouble] ?? ['Turn slowly to the right', 'All the way round, back to your spot.']
      return { ...none, title, detail }
    }
    case 'mark':
      return {
        ...none,
        title: 'Mark the treetops',
        detail: 'Unlock the tilt, put the crosshair on each and choose Mark. Go all the way round.',
      }
    case 'close':
      return {
        ...none,
        title: 'Stop on your spot',
        detail: 'Put the upright line on what you remembered, whatever the compass says.',
        ready: true,
        next: 'On the spot',
      }
    default:
      return none
  }
}

/**
 * @param {import('./traceSession.js').CutOff} cut
 * @returns {string[]} what was left out, and what to do
 */
export function describeCutOff({ side, az }) {
  const where = `around ${whole(az) % 360}° (${compassName(az)})`
  return side === 'above'
    ? [`Some trees are above the picture, ${where}.`, 'Tilt up and go round again.']
    : [`Some trees are below the picture, ${where}.`, 'Tilt down and go round again.']
}

/** @param {number} moved */
export const describeMoved = (moved) => `The compass moved ${whole(Math.abs(moved))}°.`
