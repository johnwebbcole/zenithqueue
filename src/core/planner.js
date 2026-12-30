import { STEP_MINUTES } from './sky.js'

/**
 * What the planner needs to know about a target. `clearTargets` returns these.
 * @typedef {object} Candidate
 * @property {{ id: string }} target
 * @property {{ id: string }} filter
 * @property {import('./sky.js').ClearWindow[]} windows  with the moon already taken out
 * @property {{ total: number }} score
 * @property {Date | null} [crossing]  when it crosses the meridian, if it does that night
 * @property {boolean} [tooSmall]  for the scope, so it is never planned unless chosen by hand (D-47)
 */
/**
 * One target's turn in the night.
 * @typedef {object} Block
 * @property {string} targetId
 * @property {string} filter  the filter's id
 * @property {Date} start  when setup begins. The target is already clear. A turn carried on by a replan
 *   keeps the start it had.
 * @property {Date} end  at the latest, the last step its window is known to be clear
 * @property {import('./sky.js').EndReason | 'better target'} endsBecause
 * @property {Date} [flipAt]  when the target crosses the meridian and the mount flips, if in this block (D-21)
 */

/**
 * The target being shot.
 * @typedef {object} Underway
 * @property {string} targetId
 * @property {Date} since  when its turn began
 * @property {boolean} [byHand]  whether the user chose it, so the plan has to start with it
 */

/** Slewing, centering and autofocus at the start of every block, the first one too (D-19). */
export const SWITCH_MINUTES = 10
/** The shortest block, counting its setup (D-19, Q-6). To leave setup out, add SWITCH_MINUTES. */
export const MIN_BLOCK_MINUTES = 90
/** A flip in the middle third of a block shorter than this leaves two pieces too short to be much use (D-21). */
export const SHORT_BLOCK_MINUTES = 120
/** How much of the best plan's value may be given up to avoid such a flip, as a share of it (D-21). */
export const FLIP_TRADE = 0.02

const STEP_MS = STEP_MINUTES * 60_000
const SWITCH_STEPS = SWITCH_MINUTES / STEP_MINUTES
/** Scores count in millionths of a point, so sums are exact and equal plans really compare equal. */
const SCORE_UNITS = 1e6

const firstStep = (/** @type {Date} */ time) => Math.ceil(+time / STEP_MS)
const lastStep = (/** @type {Date} */ time) => Math.floor(+time / STEP_MS)

/**
 * Whether a block's flip is a bad one: in the middle third of a short block, setup included.
 * @param {{ start: Date | number, end: Date | number, flipAt?: Date | number }} block
 * @returns {boolean}
 */
export function flipsMidBlock({ start, end, flipAt }) {
  const length = +end - +start
  if (flipAt === undefined || length >= SHORT_BLOCK_MINUTES * 60_000) return false
  const third = length / 3
  return +flipAt >= +start + third && +flipAt <= +end - third
}

/**
 * A plan from some step on: its value, its first block and the plan after that. `rank` is the
 * block's place in the list of choices, and Infinity when there is no block. Times are in ms.
 * @typedef {{ value: number, rank: number, start: number, end: number, then: Plan | null }} Plan
 */
/**
 * The best plans at each step.
 * @typedef {object} Plans
 * @property {Map<number, Plan>} waiting  the first block starts when its target clears, now or later
 * @property {Map<number, Plan>} atOnce  the first block starts at that step. None if nothing can.
 * @property {Map<number, Plan>} either  the better of the two
 */

/** @returns {Plan} the better of two, and the first when they are level */
const better = (/** @type {Plan} */ a, /** @type {Plan} */ b) =>
  b.value > a.value || (b.value === a.value && b.rank < a.rank) ? b : a

/**
 * The sequence for one scope's night with the most score-weighted minutes (D-18). A block is worth
 * its target's score times its minutes after setup.
 *
 * It works back from dawn. The best plan from any step is either to wait a step, or to shoot one
 * target until some later step and follow the best plan from there, which is already known.
 *
 * Between plans worth the same, the first block decides: the higher score, then the lower target
 * id, then the longer block.
 *
 * If that plan has bad flips, plans allowed none, then one, and so on are worked out the same way.
 * The first that is worth nearly as much is used instead (D-21).
 *
 * To plan only what is left of a night (D-22), give a `start`, and the `current` target if there is
 * one. Staying on it costs no setup, and its minutes so far count toward the shortest block. When
 * nothing else fits, it is kept until its window ends, however short that leaves it.
 *
 * One chosen by hand comes first whatever it scores, for the shortest block or longer. The rest is
 * the best plan after it. If its window leaves too little time for that, it is treated as any other.
 *
 * A target too small for the scope is left out (D-47). One chosen by hand can carry on the turn under
 * way, but gets no other.
 * @param {Candidate[]} candidates
 * @param {import('./sky.js').Night} night
 * @param {{ start?: Date, current?: Underway | null }} [from]  left out, the whole night
 * @returns {Block[]} in time order. There are gaps where nothing is clear for long enough.
 */
export function planNight(candidates, night, { start: from = night.start, current = null } = {}) {
  const dusk = firstStep(from > night.start ? from : night.start)
  const dawn = lastStep(night.end)

  const choices = candidates
    .filter(({ target, tooSmall }) => !tooSmall || (current?.byHand && target.id === current.targetId))
    .flatMap(({ target, filter, windows, score, crossing, tooSmall }) =>
      windows.map((window) => ({
        targetId: target.id,
        filter: filter.id,
        score: Math.round(score.total * SCORE_UNITS),
        clears: +window.start,
        opens: Math.max(firstStep(window.start), dusk),
        closes: Math.min(lastStep(window.end), dawn),
        endsBecause: lastStep(window.end) > dawn ? /** @type {const} */ ('dawn') : window.endsBecause,
        flipAt: crossing ? +crossing : undefined,
        onlyStays: !!tooSmall,
      })),
    )
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || (a.targetId < b.targetId ? -1 : a.targetId > b.targetId ? 1 : 0))

  /** @type {Plan} */
  const nothing = { value: 0, rank: Infinity, start: dawn * STEP_MS, end: dawn * STEP_MS, then: null }

  // The current target's choice, if it is still clear, and when its turn began.
  const stayRank = current
    ? choices.findIndex(({ targetId, opens, closes }) => targetId === current.targetId && opens <= dusk && closes > dusk)
    : -1
  const since = Math.min(+(current?.since ?? 0), dusk * STEP_MS)
  const stayCloses = choices[stayRank]?.closes ?? 0
  const mustStay = !!current?.byHand && stayCloses * STEP_MS - since >= MIN_BLOCK_MINUTES * 60_000
  /** A flip already made can't be moved. */
  const flipToCome = (/** @type {number | undefined} */ flipAt) =>
    flipAt !== undefined && flipAt >= dusk * STEP_MS ? flipAt : undefined

  /**
   * The best plan that shoots one choice from a step on.
   * @param {number} rank
   * @param {number} step
   * @param {Plans} plans  the best plans from every later step
   * @param {Plans | null} [afterBadFlip]  as for `bestPlans`
   * @param {boolean} [staying]  whether it is the current target, already set up
   * @returns {Plan} `nothing` when no block fits
   */
  function shoot(rank, step, plans, afterBadFlip, staying = false) {
    const { score, closes, flipAt } = /** @type {typeof choices[number]} */ (choices[rank])
    const start = staying ? since : step * STEP_MS
    const setup = staying ? 0 : SWITCH_STEPS
    const shortest = Math.max(step + 1, firstStep(new Date(start + MIN_BLOCK_MINUTES * 60_000)))
    const flip = staying ? flipToCome(flipAt) : flipAt
    let best = nothing
    for (let end = closes; end >= shortest; end--) {
      const bad = flipsMidBlock({ start, end: end * STEP_MS, flipAt: flip })
      const next = bad && afterBadFlip !== undefined ? afterBadFlip : plans
      const then = (end === closes ? next?.either : next?.atOnce)?.get(end)
      if (!then) continue
      best = better(best, { value: score * (end - step - setup) + then.value, rank, start, end: end * STEP_MS, then })
    }
    return best
  }

  /**
   * The best plans at every step. A target is shot from when it clears, or straight after another,
   * and until it is no longer clear, or another follows at once. The best plan does that anyway,
   * but one that avoids flips has to be held to it. Otherwise it could sit idle under a clear sky
   * only to move the middle third of a block.
   * @param {Plans | null} [afterBadFlip]  the plans to go on with after a bad flip, which have one
   *   fewer, or null to allow none. Left out, flips don't matter.
   * @returns {Plans}
   */
  function bestPlans(afterBadFlip) {
    /** @type {Plans} */
    const plans = { waiting: new Map(), atOnce: new Map(), either: new Map() }
    for (let step = dawn; step >= dusk; step--) {
      let waiting = plans.waiting.get(step + 1) ?? nothing
      let atOnce = nothing
      choices.forEach(({ opens, onlyStays }, rank) => {
        if (opens > step || onlyStays) return
        const plan = shoot(rank, step, plans, afterBadFlip)
        atOnce = better(atOnce, plan)
        if (opens === step) waiting = better(waiting, plan)
      })
      plans.waiting.set(step, waiting)
      if (atOnce !== nothing) plans.atOnce.set(step, atOnce)
      plans.either.set(step, better(waiting, atOnce))
    }
    return plans
  }

  /**
   * @returns {Plan} the best from the start, staying on the current target or not. `nothing` when it
   *   has to stay and these plans don't allow it.
   */
  const planWith = (/** @type {Plans} */ plans, /** @type {Plans | null | undefined} */ afterBadFlip) => {
    const plan = plans.waiting.get(dusk) ?? nothing
    if (stayRank < 0) return plan
    const stay = shoot(stayRank, dusk, plans, afterBadFlip, true)
    return mustStay ? stay : better(plan, stay)
  }

  const blocksOf = (/** @type {Plan} */ plan) => {
    /** @type {Block[]} */
    const blocks = []
    for (let at = /** @type {Plan | null} */ (plan); at; at = at.then) {
      const choice = choices[at.rank]
      if (!choice) break
      const { targetId, filter, clears, closes } = choice
      const flipAt = flipToCome(choice.flipAt)
      // A replan needn't wait for the next step when the target is clear already.
      const atOnce = at.start === dusk * STEP_MS && from > night.start && clears <= +from
      const [start, end] = [atOnce ? +from : at.start, at.end]
      blocks.push({
        targetId,
        filter,
        start: new Date(start),
        end: new Date(end),
        endsBecause: end < closes * STEP_MS ? 'better target' : choice.endsBecause,
        ...(flipAt !== undefined && flipAt >= start && flipAt < end ? { flipAt: new Date(flipAt) } : {}),
      })
    }
    return blocks
  }

  const best = planWith(bestPlans(), undefined)
  if (best === nothing && stayRank >= 0) {
    return blocksOf({ value: 0, rank: stayRank, start: since, end: stayCloses * STEP_MS, then: null })
  }
  const blocks = blocksOf(best)
  const badFlips = blocks.filter(flipsMidBlock).length
  /** @type {Plans | null} */
  let fewer = null
  for (let allowed = 0; allowed < badFlips; allowed++) {
    const before = fewer
    fewer = bestPlans(before)
    const plan = planWith(fewer, before)
    if (best.value - plan.value <= FLIP_TRADE * best.value) return blocksOf(plan)
  }
  return blocks
}
