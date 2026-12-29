/**
 * Which scope to set up tonight, and why (D-3, D-23). Each scope's plan already holds three of the
 * four things D-23 names: its value is score-weighted time, its scores count an unfinished project,
 * and the moon has taken its time out. Seeing is added here, and the extra weight of a target that
 * is close to its goal.
 */
import { isFineScale, pixelScale } from './gear.js'
import { eveningName } from './tonight.js'

/** @typedef {'steady' | 'average' | 'poor'} Seeing */
/**
 * What the suggestion needs to know about one scope's night.
 * @typedef {object} PlanSummary
 * @property {import('./gear.js').Rig} rig
 * @property {number} value  score-weighted minutes of its plan, 0 when it has nothing to shoot
 * @property {number} moonlessValue  what the value would be with no moon. Only used to name the reason.
 * @property {number} targets  how many different targets the plan shoots
 * @property {number} [extra]  what nearly finished targets add to `value`, 0 when left out
 * @property {number} [moonlessExtra]  what they would add to `moonlessValue`
 * @property {NearlyDone} [nearlyDone]  the one in the plan that adds most
 */
/** @typedef {{ name: string, hoursLeft: number }} NearlyDone  a target, and the hours it still needs */
/**
 * @typedef {{ kind: 'alone' }
 *   | { kind: 'only', otherRigId: string, moon: boolean }
 *   | { kind: 'seeing' | 'moon' | 'finishing' | 'better' | 'tie', otherRigId: string }} Reason
 * `alone`: there is one scope. `only`: the others have nothing to shoot, and `moon` says the moon
 * did that. `seeing`, `moon` and `finishing`: without it, `otherRigId` would have been suggested.
 */
/** @typedef {{ rigId: string, reason: Reason }} Suggestion */

/** @type {Seeing[]} */
export const SEEING = ['steady', 'average', 'poor']
/** What a night is taken for until it is marked.
 * @type {Seeing} */
export const DEFAULT_SEEING = 'average'

/** How much a plan is worth in each kind of seeing on a scope with a fine image scale (Q-7). */
export const SEEING_FACTORS = { steady: 1, average: 0.9, poor: 0.6 }

/** A target with this share of its goal collected, and not all of it, is nearly finished. */
export const NEARLY_FINISHED_SHARE = 0.75
/**
 * The extra weight of time spent on a nearly finished target, as a share of what that time is worth.
 * It comes on top of the score's points for an unfinished project, not in place of them (D-43).
 */
export const FINISHING_BONUS = 0.25

/**
 * The scopes with something to shoot, best first. A tie goes to the coarser image scale, which
 * forgives more, and then to the lower id.
 * @param {PlanSummary[]} plans
 * @param {Seeing} seeing
 * @param {'value' | 'moonlessValue'} [by]
 * @param {boolean} [finishing]  whether nearly finished targets weigh more
 */
function rank(plans, seeing, by = 'value', finishing = true) {
  const extra = by === 'value' ? 'extra' : 'moonlessExtra'
  const worth = (/** @type {PlanSummary} */ plan) =>
    (plan[by] + (finishing ? (plan[extra] ?? 0) : 0)) *
    (isFineScale(plan.rig) ? SEEING_FACTORS[seeing] : 1)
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
    ['finishing', rank(plans, seeing, 'value', false)[0]],
  ])
  for (const [kind, best] of without) {
    if (best && best.plan !== first.plan) return because({ kind, otherRigId: best.plan.rig.id })
  }
  return because({ kind: first.worth === second.worth ? 'tie' : 'better', otherRigId: second.plan.rig.id })
}

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']

/** Whether a name reads with "the" before it, as "the Heart Nebula" does and "M106" doesn't. */
const TAKES_THE = /^(?!.*’s ).* (Nebula|Nebulae|Galaxy|Galaxies|Cluster|Region|Triplet)$/

/** @returns {string} such as "the Heart Nebula needs 4 more hours" */
const needsLine = (/** @type {NearlyDone} */ { name, hoursLeft }) =>
  `${TAKES_THE.test(name) ? 'the ' : ''}${name} needs ${hoursLeft} more ${hoursLeft === 1 ? 'hour' : 'hours'}`

/**
 * The suggestion as one sentence. It claims only what the plans show, so hours are named only for a
 * target the suggested plan shoots that is nearly finished.
 * @param {Suggestion} suggestion
 * @param {PlanSummary[]} plans  the ones it was made from
 * @param {string | null} [date]  the evening's, or null for tonight
 * @returns {string}
 */
export function suggestionLine({ rigId, reason }, plans, date = null) {
  const planFor = (/** @type {string} */ id) => /** @type {PlanSummary} */ (plans.find((plan) => plan.rig.id === id))
  const { rig, targets, nearlyDone } = planFor(rigId)
  const count = `${NUMBERS[targets] ?? targets} ${targets === 1 ? 'target' : 'targets'}`
  const start = `${rig.name} ${date ? `on ${eveningName(date)}` : 'tonight'}: ${count}`
  const needs = nearlyDone ? needsLine(nearlyDone) : ''
  const also = needs && `, and ${needs}`
  if (reason.kind === 'alone') return `${start}${also}.`
  // This reason only comes up when the suggested plan has such a target.
  if (reason.kind === 'finishing') return `${start}, because ${needs}.`

  const other = planFor(reason.otherRigId).rig.name
  if (reason.kind === 'only') {
    return reason.moon
      ? `${start}, because the moon leaves ${other} nothing to plan${also}.`
      : `${start}, with nothing to plan for ${other}${also}.`
  }
  const why = {
    // Only poor or average seeing can change the answer, and the line doesn't need to say which.
    seeing: `because the seeing counts against ${other}`,
    moon: `because the moon costs ${other} more`,
    better: `a stronger night than with ${other}`,
    tie: `as strong a night as with ${other}`,
  }
  return `${start}, ${why[reason.kind]}${also}.`
}
