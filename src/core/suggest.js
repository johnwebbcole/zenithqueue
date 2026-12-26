/**
 * Which scope to set up tonight, and why (D-3, D-23). Each scope's plan already holds three of the
 * four things D-23 names: its value is score-weighted time, its scores count an unfinished project,
 * and the moon has taken its time out. Only seeing is added here.
 */
import { pixelScale } from './gear.js'

/** @typedef {'steady' | 'average' | 'poor'} Seeing */
/**
 * What the suggestion needs to know about one scope's night.
 * @typedef {object} PlanSummary
 * @property {import('./gear.js').Rig} rig
 * @property {number} value  score-weighted minutes of its plan, 0 when it has nothing to shoot
 * @property {number} moonlessValue  what the value would be with no moon. Only used to name the reason.
 * @property {number} targets  how many different targets the plan shoots
 */
/**
 * @typedef {{ kind: 'alone' }
 *   | { kind: 'only', otherRigId: string, moon: boolean }
 *   | { kind: 'seeing' | 'moon' | 'better' | 'tie', otherRigId: string }} Reason
 * `alone`: there is one scope. `only`: the others have nothing to shoot, and `moon` says the moon
 * did that. `seeing` and `moon`: without it, `otherRigId` would have been suggested.
 */
/** @typedef {{ rigId: string, reason: Reason }} Suggestion */

/** @type {Seeing[]} */
export const SEEING = ['steady', 'average', 'poor']
/** What a night is taken for until it is marked.
 * @type {Seeing} */
export const DEFAULT_SEEING = 'average'

/** How much a fine-scaled plan is worth in each kind of seeing (Q-7). */
export const SEEING_FACTORS = { steady: 1, average: 0.9, poor: 0.6 }
/** Seeing counts against image scales finer than this, in arcseconds per pixel (Q-7). */
export const FINE_SCALE_ARCSEC = 1

/**
 * The scopes with something to shoot, best first. A tie goes to the coarser image scale, which
 * forgives more, and then to the lower id.
 * @param {PlanSummary[]} plans
 * @param {Seeing} seeing
 * @param {'value' | 'moonlessValue'} [by]
 */
function rank(plans, seeing, by = 'value') {
  const worth = (/** @type {PlanSummary} */ plan) =>
    plan[by] * (pixelScale(plan.rig) < FINE_SCALE_ARCSEC ? SEEING_FACTORS[seeing] : 1)
  return plans
    .filter((plan) => plan[by] > 0)
    .map((plan) => ({ plan, worth: worth(plan) }))
    .sort(
      (a, b) =>
        b.worth - a.worth ||
        pixelScale(b.plan.rig) - pixelScale(a.plan.rig) ||
        (a.plan.rig.id < b.plan.rig.id ? -1 : 1),
    )
}

/**
 * @param {PlanSummary[]} plans  one for each scope
 * @param {Seeing} seeing
 * @returns {Suggestion | null} null when no scope has anything to shoot
 */
export function suggestRig(plans, seeing) {
  const [first, second] = rank(plans, seeing)
  if (!first) return null
  const rigId = first.plan.rig.id
  const because = (/** @type {Reason} */ reason) => ({ rigId, reason })
  if (plans.length === 1) return because({ kind: 'alone' })

  if (!second) {
    const others = plans.filter((plan) => plan !== first.plan).sort((a, b) => b.moonlessValue - a.moonlessValue)
    const other = /** @type {PlanSummary} */ (others[0])
    return because({ kind: 'only', otherRigId: other.rig.id, moon: other.moonlessValue > 0 })
  }

  const without = /** @type {const} */ ([
    ['seeing', rank(plans, 'steady')[0]],
    ['moon', rank(plans, seeing, 'moonlessValue')[0]],
  ])
  for (const [kind, best] of without) {
    if (best && best.plan !== first.plan) return because({ kind, otherRigId: best.plan.rig.id })
  }
  return because({ kind: first.worth === second.worth ? 'tie' : 'better', otherRigId: second.plan.rig.id })
}

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']

/**
 * The suggestion as one sentence. It claims only what the plans show: no hours until they are
 * collected.
 * @param {Suggestion} suggestion
 * @param {PlanSummary[]} plans  the ones it was made from
 * @returns {string}
 */
export function suggestionLine({ rigId, reason }, plans) {
  const planFor = (/** @type {string} */ id) => /** @type {PlanSummary} */ (plans.find((plan) => plan.rig.id === id))
  const { rig, targets } = planFor(rigId)
  const count = `${NUMBERS[targets] ?? targets} ${targets === 1 ? 'target' : 'targets'}`
  const start = `${rig.name} tonight: ${count}`
  if (reason.kind === 'alone') return `${start}.`

  const other = planFor(reason.otherRigId).rig.name
  if (reason.kind === 'only') {
    return reason.moon
      ? `${start}, because the moon leaves ${other} nothing to plan.`
      : `${start}, with nothing to plan for ${other}.`
  }
  const why = {
    // Only poor or average seeing can change the answer, and the line doesn't need to say which.
    seeing: `because the seeing counts against ${other}`,
    moon: `because the moon costs ${other} more`,
    better: `a stronger night than with ${other}`,
    tie: `as strong a night as with ${other}`,
  }
  return `${start}, ${why[reason.kind]}.`
}
