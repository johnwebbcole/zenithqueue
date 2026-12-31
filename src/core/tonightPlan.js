/** One night's plan for each scope, as Tonight shows it. */
import { moonThrough } from './moon.js'
import { SWITCH_MINUTES, planNight } from './planner.js'
import { hoursToGo } from './progress.js'
import { planAfter } from './replan.js'
import { STEP_MINUTES, nightOf } from './sky.js'
import { FINISHING_BONUS, NEARLY_FINISHED_SHARE, suggestRig } from './suggest.js'
import { MIN_WINDOW_MINUTES, clearTargets, tracksThrough } from './tonight.js'

/** @typedef {import('./planner.js').Block} Block */
/** @typedef {import('./tonight.js').ClearTarget} ClearTarget */
/** @typedef {import('./suggest.js').PlanSummary & { blocks: Block[], candidates: ClearTarget[] }} RigPlan */
/** @typedef {ClearTarget & { blocks: Block[] }} PlanRow  a target in the plan, and its turns */
/**
 * @typedef {object} MoonNight
 * @property {{ time: Date, alt: number }[]} curve  its altitude at every step
 * @property {{ start: Date, end: Date }[]} stretches  when it is above the horizon
 * @property {number} lit  the share of its face that is lit halfway through the night, 0 to 1
 */

const STEP_MS = STEP_MINUTES * 60_000
/** A moon below the horizon, which blocks nothing (Q-5). */
const NO_MOON = () => ({ alt: -90, lit: 0, ra: 0, dec: 0 })

/** The minutes of a turn that count: setup earns nothing. */
const shootingMinutes = (/** @type {Block} */ { start, end }) => (+end - +start) / 60_000 - SWITCH_MINUTES

/**
 * The score-weighted minutes of a plan, counted as the planner counts them: setup earns nothing.
 * @param {Block[]} blocks
 * @param {ClearTarget[]} candidates  the ones the blocks were planned from
 * @returns {number}
 */
export function planValue(blocks, candidates) {
  const scores = new Map(candidates.map(({ target, score }) => [target.id, score.total]))
  return blocks.reduce((sum, block) => sum + (scores.get(block.targetId) ?? 0) * shootingMinutes(block), 0)
}

/**
 * What a plan's nearly finished targets add to its value in the scope suggestion (D-23). Time past
 * what a target still needs adds nothing. The plan itself doesn't change.
 * @param {Block[]} blocks
 * @param {ClearTarget[]} candidates  the ones the blocks were planned from
 * @returns {{ extra: number, nearlyDone?: import('./suggest.js').NearlyDone }}
 */
export function finishingWork(blocks, candidates) {
  let extra = 0
  let most = 0
  /** @type {import('./suggest.js').NearlyDone | undefined} */
  let nearlyDone
  for (const { target, score, progress } of candidates) {
    const { hours = 0, goalHours } = progress ?? {}
    if (goalHours === undefined || hours >= goalHours || hours < NEARLY_FINISHED_SHARE * goalHours) continue
    const planned = blocks
      .filter(({ targetId }) => targetId === target.id)
      .reduce((sum, block) => sum + shootingMinutes(block), 0)
    const adds = FINISHING_BONUS * score.total * Math.min(planned, (goalHours - hours) * 60)
    extra += adds
    if (adds > most) {
      most = adds
      nearlyDone = { name: target.names[0] ?? target.id, hoursLeft: hoursToGo(hours, goalHours) }
    }
  }
  return { extra, ...(nearlyDone && { nearlyDone }) }
}

/**
 * @param {import('./target.js').Target[]} targets
 * @param {import('./tonight.js').NightOptions} options
 * @param {ReturnType<typeof moonThrough>} [moon]  for this site, to share between scopes
 * @param {ReturnType<typeof tracksThrough>} [tracks]  for this site and night, to share between scopes
 * @returns {RigPlan}
 */
export function planForRig(
  targets,
  options,
  moon = moonThrough({ ...options.site }),
  tracks = tracksThrough(options.site, options.night),
) {
  const candidates = clearTargets(targets, options, moon, tracks)
  const blocks = planNight(candidates, options.night)
  const moonless = clearTargets(targets, options, NO_MOON, tracks)
  const moonlessBlocks = planNight(moonless, options.night)
  return {
    rig: options.rig,
    candidates,
    blocks,
    value: planValue(blocks, candidates),
    moonlessValue: planValue(moonlessBlocks, moonless),
    ...finishingWork(blocks, candidates),
    moonlessExtra: finishingWork(moonlessBlocks, moonless).extra,
    targets: new Set(blocks.map((block) => block.targetId)).size,
  }
}

/**
 * One night's plan for each scope. The sky is the same for all of them, so it is worked out once.
 * @param {import('./target.js').Target[]} targets
 * @param {import('./gear.js').Rig[]} rigs
 * @param {Omit<import('./tonight.js').NightOptions, 'rig'>} options
 * @returns {RigPlan[]} in the scopes' order
 */
export function planForRigs(targets, rigs, options) {
  const moon = moonThrough({ ...options.site })
  const tracks = tracksThrough(options.site, options.night)
  return rigs.map((rig) => planForRig(targets, { ...options, rig }, moon, tracks))
}

/** Why a scope has nothing to plan, to go in a sentence. */
export const NOTHING_FITS = `no target can be shot for ${MIN_WINDOW_MINUTES} minutes in one stretch, away from the trees and the moon`

/**
 * @param {Pick<RigPlan, 'candidates'>} plan
 * @returns {boolean} whether a target was clear for long enough and still left out of the plan (D-47)
 */
export const leavesOut = ({ candidates }) => candidates.some(({ tooSmall }) => tooSmall)

/**
 * A date's night and each scope's plan for it, for Tonight and for an AI agent, so the two can't differ.
 * @param {import('./target.js').Target[]} targets
 * @param {import('./gear.js').Rig[]} rigs
 * @param {Omit<import('./tonight.js').NightOptions, 'rig' | 'night'> & { date: string }} options  `date`
 *   is the evening's, or '' for none
 * @returns {{ night: import('./sky.js').Night | null, plans: RigPlan[] }} no night when it never gets dark
 */
export function plansOn(targets, rigs, { date, ...options }) {
  const night = date ? nightOf(date, options.site) : null
  return { night, plans: night ? planForRigs(targets, rigs, { ...options, night }) : [] }
}

/**
 * The scope suggested and the one chosen, with the chosen one's plan as Next up has left it.
 * @param {ReturnType<typeof plansOn>} planned
 * @param {import('./settings.js').Choice} choice
 * @param {import('./nextUp.js').Change[]} changes  those made on Next up to the chosen scope's night
 * @returns {{
 *   suggestion: import('./suggest.js').Suggestion | null,
 *   chosen: RigPlan | undefined,
 *   planned: ReturnType<typeof planAfter> | null,
 * }}
 */
export function choiceOn({ night, plans }, choice, changes) {
  const chosen = plans.find(({ rig }) => rig.id === choice.rigId)
  return {
    suggestion: suggestRig(plans, choice.seeing),
    chosen,
    planned: chosen && night ? planAfter(changes, { ...chosen, night }) : null,
  }
}

/**
 * @param {Pick<RigPlan, 'blocks' | 'candidates'>} plan
 * @returns {PlanRow[]} one for each target shot, in the order first shot
 */
export function planRows({ blocks, candidates }) {
  /** @type {Map<string, PlanRow>} */
  const rows = new Map()
  for (const block of blocks) {
    const candidate = candidates.find(({ target }) => target.id === block.targetId)
    if (!candidate) continue
    const row = rows.get(block.targetId) ?? { ...candidate, blocks: [] }
    row.blocks.push(block)
    rows.set(block.targetId, row)
  }
  return [...rows.values()]
}

/**
 * @param {import('./sky.js').Night} night
 * @param {import('./sky.js').Site} site
 * @returns {MoonNight}
 */
export function moonUp(night, site) {
  const moon = moonThrough(site)
  /** @type {MoonNight['curve']} */
  const curve = []
  /** @type {MoonNight['stretches']} */
  const stretches = []
  /** @type {MoonNight['stretches'][number] | null} */
  let open = null
  for (let t = Math.ceil(+night.start / STEP_MS) * STEP_MS; t <= +night.end; t += STEP_MS) {
    const time = new Date(t)
    const { alt } = moon(time)
    curve.push({ time, alt })
    if (alt <= 0) open = null
    else if (open) open.end = time
    else stretches.push((open = { start: time, end: time }))
  }
  return { curve, stretches, lit: moon(new Date((+night.start + +night.end) / 2)).lit }
}
