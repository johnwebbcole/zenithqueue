/**
 * What to show at the scope: the current target, what comes after it, and what to shoot if it has
 * to change (D-22). The time is passed in, so nothing here reads the clock.
 */
import { MIN_BLOCK_MINUTES, SWITCH_MINUTES } from './planner.js'

/** @typedef {import('./planner.js').Block} Block */
/** @typedef {import('./planner.js').Candidate} Candidate  what `clearTargets` returns */
/** @typedef {import('./sky.js').ClearWindow} ClearWindow */
/** @typedef {{ targetId: string, since: Date }} ManualPick  a target chosen by hand, and when */
/**
 * @typedef {object} Turn
 * @property {string} targetId
 * @property {string} filter  the filter's id
 * @property {Date} end
 * @property {number} minutesLeft  whole minutes, rounded down
 * @property {Block['endsBecause']} endsBecause
 * @property {Date} [flipAt]  a meridian flip still to come in this turn. Only for the current one.
 */
/**
 * @typedef {object} NextUp
 * @property {'before' | 'night' | 'after'} phase  before full dark, during it, or after it
 * @property {(Turn & { manual: boolean }) | null} current  `manual` when it was chosen by hand
 * @property {Block | null} next  the next planned turn
 * @property {Turn[]} replacements  best first, three at most
 * @property {boolean} picked  whether the last pick is in force, so there is something to undo
 */
export const REPLACEMENTS = 3

const KEY = 'zenithqueue.next'
const MINUTE_MS = 60_000

const minutesTo = (/** @type {Date} */ end, /** @type {Date} */ now) => (+end - +now) / MINUTE_MS

/** @returns {ClearWindow | undefined} the window the target is clear in now */
const windowAt = (/** @type {Candidate} */ { windows }, /** @type {Date} */ now) =>
  windows.find(({ start, end }) => start <= now && now < end)

/** @returns {Turn} */
const turn = (
  /** @type {string} */ targetId,
  /** @type {string} */ filter,
  /** @type {Date} */ end,
  /** @type {Block['endsBecause']} */ endsBecause,
  /** @type {Date} */ now,
) => ({ targetId, filter, end, minutesLeft: Math.floor(minutesTo(end, now)), endsBecause })

/** @returns {{ flipAt?: Date }} the flip, if it is still to come before the turn ends */
const flipDue = (/** @type {Date | null | undefined} */ flip, /** @type {Date} */ end, /** @type {Date} */ now) =>
  flip && flip > now && flip < end ? { flipAt: flip } : {}

/**
 * A pick holds while the window it was made in lasts. If the target comes back later in the night
 * (D-20), the plan decides again.
 * @returns {(Turn & { manual: boolean }) | null}
 */
function pickedTurn(/** @type {ManualPick | undefined} */ pick, /** @type {Candidate[]} */ candidates, /** @type {Date} */ now) {
  const candidate = pick && candidates.find(({ target }) => target.id === pick.targetId)
  const window = candidate && windowAt(candidate, now)
  if (!pick || !candidate || !window || window.start > pick.since) return null
  return {
    ...turn(candidate.target.id, candidate.filter.id, window.end, window.endsBecause, now),
    ...flipDue(candidate.crossing, window.end, now),
    manual: true,
  }
}

/**
 * @param {number} minutes  whole minutes
 * @returns {string} such as 2 h 19 min
 */
export function duration(minutes) {
  if (minutes < 1) return 'under 1 min'
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}

/**
 * The clear targets with time for a turn of their own (D-14, Q-6), ranked as the planner values a
 * turn: the score times the minutes left after setup (D-22).
 * @returns {Turn[]}
 */
function replacementsAt(/** @type {Candidate[]} */ candidates, /** @type {Date} */ now, /** @type {string=} */ currentId) {
  return candidates
    .flatMap((candidate) => {
      const { target, filter, score } = candidate
      const window = target.id === currentId ? undefined : windowAt(candidate, now)
      if (!window || minutesTo(window.end, now) < MIN_BLOCK_MINUTES) return []
      const worth = score.total * (minutesTo(window.end, now) - SWITCH_MINUTES)
      return [{ worth, score: score.total, turn: turn(target.id, filter.id, window.end, window.endsBecause, now) }]
    })
    .sort((a, b) => b.worth - a.worth || b.score - a.score || (a.turn.targetId < b.turn.targetId ? -1 : 1))
    .slice(0, REPLACEMENTS)
    .map((ranked) => ranked.turn)
}

/**
 * @param {Date} now
 * @param {{ night: import('./sky.js').Night, blocks: Block[] }} plan  one scope's night
 * @param {Candidate[]} candidates  the targets the plan was made from
 * @param {ManualPick[]} [picks]  chosen by hand, oldest first. Only the last counts.
 * @returns {NextUp}
 */
export function nextUp(now, { night, blocks }, candidates, picks = []) {
  const nothing = { current: null, next: null, replacements: [], picked: false }
  if (now >= night.end) return { phase: 'after', ...nothing }
  if (now < night.start) return { phase: 'before', ...nothing, next: blocks[0] ?? null }

  const block = blocks.find(({ start, end }) => start <= now && now < end)
  const planned = block
    ? {
        ...turn(block.targetId, block.filter, block.end, block.endsBecause, now),
        ...flipDue(block.flipAt, block.end, now),
        manual: false,
      }
    : null
  const byHand = pickedTurn(picks.at(-1), candidates, now)
  // Picking what the plan says to shoot now is going back to the plan.
  const current = byHand && byHand.targetId !== planned?.targetId ? byHand : planned
  const next = blocks.find(({ start, targetId }) => start > now && !(current?.manual && targetId === current.targetId))
  return {
    phase: 'night',
    current,
    next: next ?? null,
    replacements: replacementsAt(candidates, now, current?.targetId),
    picked: byHand !== null,
  }
}

/**
 * The picks to keep after choosing a target. Undo is dropping the last one.
 * @param {ManualPick[]} picks
 * @param {{ picked: boolean }} view
 * @param {string} targetId
 * @param {Date} now
 * @returns {ManualPick[]}
 */
export function withPick(picks, view, targetId, now) {
  return [...(view.picked ? picks : []), { targetId, since: now }]
}

/** @typedef {{ date: string, rigId: string }} Outing  the evening's date and the scope set up */

/**
 * @param {import('./settings.js').Store} store
 * @param {Outing} outing
 * @returns {ManualPick[]} the picks saved for that night and scope
 */
export function loadPicks(store, { date, rigId }) {
  try {
    /** @type {{ date?: unknown, rigId?: unknown, picks?: unknown } | null} */
    const saved = JSON.parse(store.getItem(KEY) ?? 'null')
    if (saved?.date !== date || saved.rigId !== rigId || !Array.isArray(saved.picks)) return []
    return saved.picks.flatMap((/** @type {{ targetId?: unknown, since?: unknown } | null} */ pick) => {
      const since = new Date(typeof pick?.since === 'string' ? pick.since : NaN)
      return typeof pick?.targetId === 'string' && !Number.isNaN(+since) ? [{ targetId: pick.targetId, since }] : []
    })
  } catch {
    return []
  }
}

/**
 * Keep the picks over a reload. A full or blocked store only means they are forgotten.
 * @param {import('./settings.js').Store} store
 * @param {Outing} outing
 * @param {ManualPick[]} picks
 * @returns {void}
 */
export function savePicks(store, { date, rigId }, picks) {
  try {
    store.setItem(KEY, JSON.stringify({ date, rigId, picks }))
  } catch {
    // The screen still shows the pick.
  }
}
