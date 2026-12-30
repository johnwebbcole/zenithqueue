/**
 * What to show at the scope: the current target, what comes after it, and what to shoot if it has
 * to change (D-22). The time is passed in, so nothing here reads the clock.
 */
import { MIN_BLOCK_MINUTES, SWITCH_MINUTES } from './planner.js'

/** @typedef {import('./planner.js').Block} Block */
/** @typedef {import('./planner.js').Candidate} Candidate  what `clearTargets` returns */
/** @typedef {import('./sky.js').ClearWindow} ClearWindow */
/** @typedef {{ targetId: string, since: Date }} ManualPick  a target chosen by hand, and when */
/** @typedef {{ replanned: Date, current: import('./planner.js').Underway | null }} Replan  when, and the target being shot then */
/** @typedef {ManualPick | Replan} Change  what was done to the plan. Undo takes back the last one in force. */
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
 * @property {(Turn & { manual: boolean, since: Date, byHand?: true }) | null} current  `manual` when it was
 *   chosen by hand and the plan has something else. `byHand` when it was chosen by hand, in the plan or
 *   not, so a replan stays on it.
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
 * @returns {NextUp['current']}
 */
function pickedTurn(/** @type {ManualPick | undefined} */ pick, /** @type {Candidate[]} */ candidates, /** @type {Date} */ now) {
  const candidate = pick && candidates.find(({ target }) => target.id === pick.targetId)
  const window = candidate && windowAt(candidate, now)
  if (!pick || !candidate || !window || window.start > pick.since) return null
  return {
    ...turn(candidate.target.id, candidate.filter.id, window.end, window.endsBecause, now),
    ...flipDue(candidate.crossing, window.end, now),
    manual: true,
    byHand: true,
    since: pick.since,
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

/** @returns {change is Replan} */
const isReplan = (/** @type {Change} */ change) => 'replanned' in change

/**
 * @param {Change[]} changes
 * @returns {{ earlier: Change[], replan: Replan | null, picks: ManualPick[] }} the last replan, what
 *   came before it, and the targets chosen by hand since, which are the only ones that still count
 */
export function lastReplan(changes) {
  const at = changes.findLastIndex(isReplan)
  const replan = changes[at]
  return {
    earlier: changes.slice(0, Math.max(0, at)),
    replan: replan && isReplan(replan) ? replan : null,
    picks: changes.slice(at + 1).flatMap((change) => (isReplan(change) ? [] : [change])),
  }
}

/**
 * @param {Block} block  of the plan after this replan
 * @param {Replan | null} replan
 * @returns {boolean} whether it is the turn the target chosen by hand had then, carried on. A later
 *   turn for the same target is the planner's choice.
 */
export function carriesOnPick({ targetId, start }, replan) {
  return !!replan?.current?.byHand && targetId === replan.current.targetId && start <= replan.replanned
}

/**
 * @param {Date} now
 * @param {{ night: import('./sky.js').Night, blocks: Block[] }} plan  one scope's night
 * @param {Candidate[]} candidates  the targets the plan was made from
 * @param {Change[]} [changes]  oldest first. Only the last target chosen since the last replan counts.
 * @returns {NextUp}
 */
export function nextUp(now, { night, blocks }, candidates, changes = []) {
  const nothing = { current: null, next: null, replacements: [], picked: false }
  if (now >= night.end) return { phase: 'after', ...nothing }
  if (now < night.start) return { phase: 'before', ...nothing, next: blocks[0] ?? null }

  const { replan, picks } = lastReplan(changes)
  const block = blocks.find(({ start, end }) => start <= now && now < end)
  /** @type {NextUp['current']} */
  const planned = block
    ? {
        ...turn(block.targetId, block.filter, block.end, block.endsBecause, now),
        ...flipDue(block.flipAt, block.end, now),
        manual: false,
        ...(carriesOnPick(block, replan) ? { byHand: true } : {}),
        since: block.start,
      }
    : null
  const pick = pickedTurn(picks.at(-1), candidates, now)
  // Picking what the plan says to shoot now is going back to the plan, but it is still a choice made
  // by hand, and it has been shot only since then.
  const inPlan = pick && planned?.targetId === pick.targetId
  const current = inPlan ? { ...planned, byHand: /** @type {const} */ (true), since: pick.since } : (pick ?? planned)
  const next = blocks.find(({ start, targetId }) => start > now && !(current?.manual && targetId === current.targetId))
  return {
    phase: 'night',
    current,
    next: next ?? null,
    replacements: replacementsAt(candidates, now, current?.targetId),
    picked: pick !== null,
  }
}

/** @returns {Change[]} the changes still in force: a pick whose window has ended is not */
function inForce(/** @type {Change[]} */ changes, /** @type {{ picked: boolean }} */ { picked }) {
  const { earlier, replan } = lastReplan(changes)
  return picked ? changes : replan ? [...earlier, replan] : []
}

/**
 * The changes to keep after choosing a target.
 * @param {Change[]} changes
 * @param {{ picked: boolean }} view
 * @param {string} targetId
 * @param {Date} now
 * @returns {Change[]}
 */
export function withPick(changes, view, targetId, now) {
  return [...inForce(changes, view), { targetId, since: now }]
}

/**
 * Whether there is anything to replan. A night whose plan is empty can still have a target chosen by
 * hand, since one too small for the plan is offered as a replacement (D-47).
 * @param {Block[]} blocks  the whole night's plan
 * @param {Pick<NextUp, 'current'>} view
 * @returns {boolean}
 */
export function canReplan(blocks, { current }) {
  return blocks.length > 0 || current !== null
}

/**
 * The changes to keep after replanning from now. The target being shot, chosen by hand or not, is
 * the one the new plan can stay on. One chosen by hand is the one it has to stay on if it can.
 * @param {Change[]} changes
 * @param {Pick<NextUp, 'picked' | 'current'>} view
 * @param {Date} now
 * @param {{ targetId: string, at: Date } | null} [raised]  the target shown when the trees were last
 *   raised. If that put another in its place, the other has been shot only since then.
 * @returns {Change[]}
 */
export function withReplan(changes, view, now, raised = null) {
  const kept = inForce(changes, view)
  if (!view.current) return [...kept, { replanned: now, current: null }]
  const { targetId, since, byHand } = view.current
  const swapped = raised && raised.targetId !== targetId && raised.at > since
  const current = { targetId, since: swapped ? raised.at : since, ...(byHand && { byHand }) }
  return [...kept, { replanned: now, current }]
}

/**
 * Undo the last pick in force, or else the last replan, which brings back the plan before it and any
 * target chosen by hand then.
 * @param {Change[]} changes
 * @param {{ picked: boolean }} view
 * @returns {Change[]}
 */
export function withoutLast(changes, view) {
  return inForce(changes, view).slice(0, -1)
}

/** @typedef {{ date: string, rigId: string }} Outing  the evening's date and the scope set up */

/** @returns {ManualPick | null} */
function readPick(/** @type {unknown} */ saved) {
  const { targetId, since } = /** @type {{ targetId?: unknown, since?: unknown }} */ (saved ?? {})
  const time = new Date(typeof since === 'string' ? since : NaN)
  return typeof targetId === 'string' && !Number.isNaN(+time) ? { targetId, since: time } : null
}

/**
 * The target a replan was made on. One saved before `byHand` was noted loads without it, so that
 * night's plan stays as it was shown.
 * @returns {import('./planner.js').Underway | null}
 */
function readUnderway(/** @type {unknown} */ saved) {
  const pick = readPick(saved)
  const { byHand } = /** @type {{ byHand?: unknown }} */ (saved ?? {})
  return pick && byHand === true ? { ...pick, byHand } : pick
}

/** @returns {Change | null} */
function readChange(/** @type {unknown} */ saved) {
  const { replanned, current } = /** @type {{ replanned?: unknown, current?: unknown }} */ (saved ?? {})
  if (typeof replanned !== 'string') return readPick(saved)
  const time = new Date(replanned)
  return Number.isNaN(+time) ? null : { replanned: time, current: readUnderway(current) }
}

/**
 * @param {import('./settings.js').Store} store
 * @param {Outing} outing
 * @returns {Change[]} the changes saved for that night and scope
 */
export function loadChanges(store, { date, rigId }) {
  try {
    /** @type {{ date?: unknown, rigId?: unknown, picks?: unknown } | null} */
    const saved = JSON.parse(store.getItem(KEY) ?? 'null')
    if (saved?.date !== date || saved.rigId !== rigId || !Array.isArray(saved.picks)) return []
    return saved.picks.flatMap((change) => readChange(change) ?? [])
  } catch {
    return []
  }
}

/**
 * Keep the changes over a reload. A full or blocked store only means they are forgotten.
 * @param {import('./settings.js').Store} store
 * @param {Outing} outing
 * @param {Change[]} changes
 * @returns {void}
 */
export function saveChanges(store, { date, rigId }, changes) {
  try {
    // Under the name used when a pick was the only change.
    store.setItem(KEY, JSON.stringify({ date, rigId, picks: changes }))
  } catch {
    // The screen still shows the change.
  }
}
