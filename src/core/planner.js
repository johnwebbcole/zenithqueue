import { STEP_MINUTES } from './sky.js'

/**
 * What the planner needs to know about a target. `clearTargets` returns these.
 * @typedef {object} Candidate
 * @property {{ id: string }} target
 * @property {{ id: string }} filter
 * @property {import('./sky.js').ClearWindow[]} windows  with the moon already taken out
 * @property {{ total: number }} score
 */
/**
 * One target's turn in the night.
 * @typedef {object} Block
 * @property {string} targetId
 * @property {string} filter  the filter's id
 * @property {Date} start  when setup begins. The target is already clear.
 * @property {Date} end  at the latest, the last step its window is known to be clear
 * @property {import('./sky.js').EndReason | 'better target'} endsBecause
 */

/** Slewing, centering and autofocus at the start of every block, the first one too (D-19). */
export const SWITCH_MINUTES = 10
/** The shortest block, counting its setup (D-19, Q-6). To leave setup out, add SWITCH_MINUTES. */
export const MIN_BLOCK_MINUTES = 90

const STEP_MS = STEP_MINUTES * 60_000
const SWITCH_STEPS = SWITCH_MINUTES / STEP_MINUTES
const MIN_BLOCK_STEPS = MIN_BLOCK_MINUTES / STEP_MINUTES
/** Scores count in millionths of a point, so sums are exact and equal plans really compare equal. */
const SCORE_UNITS = 1e6

const firstStep = (/** @type {Date} */ time) => Math.ceil(+time / STEP_MS)
const lastStep = (/** @type {Date} */ time) => Math.floor(+time / STEP_MS)

/**
 * The sequence for one scope's night with the most score-weighted minutes (D-18). A block is worth
 * its target's score times its minutes after setup.
 *
 * It works back from dawn. The best plan from any step is either to wait a step, or to shoot one
 * target until some later step and follow the best plan from there, which is already known.
 *
 * Between plans worth the same, the first block decides: the higher score, then the lower target
 * id, then the longer block.
 * @param {Candidate[]} candidates
 * @param {import('./sky.js').Night} night
 * @returns {Block[]} in time order. There are gaps where nothing is clear for long enough.
 */
export function planNight(candidates, night) {
  const dusk = firstStep(night.start)
  const dawn = lastStep(night.end)

  const choices = candidates
    .flatMap(({ target, filter, windows, score }) =>
      windows.map((window) => ({
        targetId: target.id,
        filter: filter.id,
        score: Math.round(score.total * SCORE_UNITS),
        opens: firstStep(window.start),
        closes: Math.min(lastStep(window.end), dawn),
        endsBecause: lastStep(window.end) > dawn ? /** @type {const} */ ('dawn') : window.endsBecause,
      })),
    )
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || (a.targetId < b.targetId ? -1 : a.targetId > b.targetId ? 1 : 0))

  /**
   * The best plan from a step on: its value, and its first block. `rank` is that block's place in
   * `choices`, and Infinity when there is no block.
   * @typedef {{ value: number, rank: number, start: number, end: number }} Best
   */
  /** @type {Best} */
  const nothing = { value: 0, rank: Infinity, start: dawn, end: dawn }
  /** @type {Map<number, Best>} */
  const bestFrom = new Map()
  const planFrom = (/** @type {number} */ step) => bestFrom.get(step) ?? nothing

  for (let step = dawn; step >= dusk; step--) {
    let best = planFrom(step + 1)
    choices.forEach(({ score, opens, closes }, rank) => {
      if (opens > step) return
      for (let end = closes; end >= step + MIN_BLOCK_STEPS; end--) {
        const value = score * (end - step - SWITCH_STEPS) + planFrom(end).value
        if (value > best.value || (value === best.value && rank < best.rank)) best = { value, rank, start: step, end }
      }
    })
    bestFrom.set(step, best)
  }

  /** @type {Block[]} */
  const blocks = []
  let plan = planFrom(dusk)
  for (let choice = choices[plan.rank]; choice; choice = choices[plan.rank]) {
    blocks.push({
      targetId: choice.targetId,
      filter: choice.filter,
      start: new Date(plan.start * STEP_MS),
      end: new Date(plan.end * STEP_MS),
      endsBecause: plan.end < choice.closes ? 'better target' : choice.endsBecause,
    })
    plan = planFrom(plan.end)
  }
  return blocks
}
