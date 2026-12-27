/** The night after Replan from now: what is left of it, and how that differs from before (D-22). */
import { lastReplan } from './nextUp.js'
import { planNight } from './planner.js'

/** @typedef {import('./planner.js').Block} Block */
/** @typedef {import('./nextUp.js').Change} Change */
/** @typedef {{ block: Block, change: 'same' | 'moved' | 'new', was: Block | null }} ChangedTurn  `was` is the turn it replaces */

/**
 * Only when each replan was made, and on which target, is kept. The plan is worked out again from
 * those, so it follows a corrected tree line and still starts from the same time.
 * @param {Change[]} changes
 * @param {{ night: import('./sky.js').Night, candidates: import('./planner.js').Candidate[], blocks: Block[] }} plan  the whole night's
 * @returns {{ blocks: Block[], earlier: Block[] | null, from: Date | null }} the plan now, the one the
 *   last replan took the place of, and when that was. Both null with no replan.
 */
export function planAfter(changes, plan) {
  const { earlier, replan } = lastReplan(changes)
  if (!replan) return { blocks: plan.blocks, earlier: null, from: null }
  return {
    blocks: planNight(plan.candidates, plan.night, { start: replan.replanned, current: replan.current }),
    earlier: planAfter(earlier, plan).blocks,
    from: replan.replanned,
  }
}

/**
 * @param {Block[]} before
 * @param {Block[]} after
 * @param {Date} from  when the replan was made. What came before that is left out.
 * @returns {{ turns: ChangedTurn[], dropped: Block[] }}
 */
export function whatChanged(before, after, from) {
  const left = before.filter(({ end }) => end > from)
  const startOf = (/** @type {Block} */ { start }) => Math.max(+start, +from)
  const alike = (/** @type {Block} */ a, /** @type {Block} */ b) =>
    a.targetId === b.targetId && startOf(a) === startOf(b) && +a.end === +b.end
  const turns = after.map((block) => {
    const same = left.findIndex((was) => alike(was, block))
    const at = same < 0 ? left.findIndex(({ targetId }) => targetId === block.targetId) : same
    const was = at < 0 ? null : (left.splice(at, 1)[0] ?? null)
    /** @type {ChangedTurn['change']} */
    const change = same >= 0 ? 'same' : was ? 'moved' : 'new'
    return { block, change, was }
  })
  return { turns, dropped: left }
}
