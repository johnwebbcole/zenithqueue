import { frameArcmin, isBroadband, isFineScale, pixelScale } from './gear.js'

/** @typedef {import('./gear.js').Filter} Filter */
/** @typedef {import('./target.js').Target} Target */
/** @typedef {'clearTime' | 'frameFit' | 'signal' | 'altitude' | 'project'} ScorePart */
/** @typedef {{ minutes: number, averageAlt: number }} ScoredWindow  averageAlt in degrees */
/** @typedef {{ hours: number, goalHours?: number }} Progress  hours collected so far, and the goal if one is set */
/**
 * @typedef {object} Score
 * @property {number} total  out of 100, not rounded
 * @property {Record<ScorePart, number>} parts  points for each, adding up to the total
 * @property {boolean} rated  false when the signal is unknown, so its points are a placeholder
 */

/** The most points each part can earn (D-43). Starting points, to tune after real nights. */
export const WEIGHTS = { clearTime: 30, frameFit: 25, signal: 25, altitude: 10, project: 10 }

/**
 * How much higher an SII filter's signal share must be to beat an Ha/OIII one (D-44). Each line is
 * measured against its own full mark, which flatters SII. To tune after real nights.
 */
export const SII_MARGIN = 0.05

/** Where each part reaches full marks and nothing. Points fall in straight lines between (Q-4). */
export const MARKS = {
  clearTime: { zeroMinutes: 0, fullMinutes: 240 },
  /**
   * The target's long side as a share of the frame's sides: `zeroBelow` and `fullFrom` of the short one,
   * `fullTo` and `zeroAbove` of the long one (D-43). On a scope with a fine image scale, a target of
   * `smallPixels` still earns `smallShare` of the points, however little of the frame it fills. On any
   * other it loses points as it fills less, down to none at `zeroBelow` (D-42). There, the automatic plan
   * leaves out a target below `planFrom` of the short side, which changes no score (D-47).
   */
  frameFit: { zeroBelow: 0, planFrom: 0.05, fullFrom: 0.25, fullTo: 0.8, zeroAbove: 2, smallPixels: 250, smallShare: 0.8 },
  /** Unknown signal earns this share (Q-1). */
  signal: { unknownShare: 0.5 },
  altitude: { zeroDeg: 30, fullDeg: 60 },
}

/** Hb has no measurement of its own (D-27). Hydrogen gives off about this much Hb for its Ha. */
export const HB_PER_HA = 0.35

/** These shine at every color, so a dual-band filter would block most of their light. */
const BROADBAND_TYPES = new Set(['galaxy', 'cluster', 'reflection'])

/** How far a value is from `zero` to `full`, held between 0 and 1. */
const ramp = (/** @type {number} */ value, /** @type {number} */ zero, /** @type {number} */ full) =>
  Math.min(1, Math.max(0, (value - zero) / (full - zero)))

/** @returns {number} 0 to 1 */
function frameShare(/** @type {Target} */ target, /** @type {import('./gear.js').Rig} */ rig) {
  const { zeroBelow, fullFrom, fullTo, zeroAbove, smallPixels, smallShare } = MARKS.frameFit
  const [long] = target.sizeArcmin
  const frame = frameArcmin(rig)
  const share = long / Math.min(...frame)
  if (share >= fullFrom) return ramp(long / Math.max(...frame), zeroAbove, fullTo)
  if (!isFineScale(rig)) return ramp(share, zeroBelow, fullFrom)
  const pixels = (long * 60) / pixelScale(rig)
  if (pixels < smallPixels) return smallShare * ramp(pixels, 0, smallPixels)
  const fullPixels = (pixels * fullFrom) / share
  return smallShare + (1 - smallShare) * ramp(pixels, smallPixels, fullPixels)
}

/**
 * Whether the automatic plan leaves a target out, because it spans too little of a coarse scope's frame (D-47).
 * @param {Target} target
 * @param {import('./gear.js').Rig} rig
 * @returns {boolean} always false on a scope with a fine image scale
 */
export function isTooSmall(target, rig) {
  return !isFineScale(rig) && target.sizeArcmin[0] < MARKS.frameFit.planFrom * Math.min(...frameArcmin(rig))
}

/**
 * How bright a target is in the lines a filter passes, averaged over them.
 * @returns {number | undefined} 0 to 1, or undefined when a line isn't known
 */
function signalShare(/** @type {Target} */ { signal = {} }, /** @type {Filter} */ filter) {
  let sum = 0
  for (const band of filter.passes) {
    if (band === 'broadband') return undefined
    const bright = band === 'hb' ? signal.ha && signal.ha * HB_PER_HA : signal[band]
    if (bright === undefined) return undefined
    sum += bright
  }
  return filter.passes.length ? sum / filter.passes.length : undefined
}

/**
 * Score a target out of 100 for one night, scope and filter (D-43).
 * @param {Target} target
 * @param {ScoredWindow[]} windows  the stretches that can be used, with the moon already taken out
 * @param {import('./gear.js').Rig} rig
 * @param {Filter} filter
 * @param {Progress} [progress]  left out, or with no goal, the project counts as unfinished (Q-2)
 * @returns {Score}
 */
export function scoreTarget(target, windows, rig, filter, progress) {
  const minutes = windows.reduce((sum, w) => sum + w.minutes, 0)
  const averageAlt = minutes ? windows.reduce((sum, w) => sum + w.averageAlt * w.minutes, 0) / minutes : 0
  const signal = signalShare(target, filter)

  const parts = {
    clearTime: WEIGHTS.clearTime * ramp(minutes, MARKS.clearTime.zeroMinutes, MARKS.clearTime.fullMinutes),
    frameFit: WEIGHTS.frameFit * frameShare(target, rig),
    signal: WEIGHTS.signal * (signal ?? MARKS.signal.unknownShare),
    altitude: WEIGHTS.altitude * ramp(averageAlt, MARKS.altitude.zeroDeg, MARKS.altitude.fullDeg),
    project: projectPoints(progress),
  }
  return { total: totalOf(parts), parts, rated: signal !== undefined }
}

const totalOf = (/** @type {Score['parts']} */ parts) => Object.values(parts).reduce((sum, points) => sum + points, 0)

const projectPoints = (/** @type {Progress | undefined} */ progress) =>
  progress?.goalHours !== undefined && progress.hours >= progress.goalHours ? 0 : WEIGHTS.project

/**
 * A score worked out before the hours were known, or since changed. Nothing else in it depends on them.
 * @param {Score} score
 * @param {Progress} [progress]
 * @returns {Score}
 */
export function withProgress(score, progress) {
  const parts = { ...score.parts, project: projectPoints(progress) }
  return { ...score, parts, total: totalOf(parts) }
}

/**
 * @param {Score[]} scores  at least one
 * @returns {Score} the average of each part, and so of the total
 */
export function averageScore(scores) {
  const mean = (/** @type {ScorePart} */ part) => scores.reduce((sum, { parts }) => sum + parts[part], 0) / scores.length
  const parts = {
    clearTime: mean('clearTime'),
    frameFit: mean('frameFit'),
    signal: mean('signal'),
    altitude: mean('altitude'),
    project: mean('project'),
  }
  return { total: totalOf(parts), parts, rated: scores.every(({ rated }) => rated) }
}

/**
 * The filter that suits a target best (D-19). Galaxies, clusters and reflection nebulae need a
 * broadband one. The rest take the narrowband filter whose lines are brightest, except that one
 * passing SII must beat the best without it by `SII_MARGIN` (D-44). With no brightness known it is
 * the first in the wheel, and broadband when the wheel has nothing narrower.
 * @param {Target} target
 * @param {Filter[]} filters  in wheel order
 * @returns {Filter | undefined} undefined when nothing in the wheel suits it
 */
export function bestFilter(target, filters) {
  const broadband = filters.find(isBroadband)
  if (BROADBAND_TYPES.has(target.type)) return broadband

  // A filter that passes nothing is a cover, not a choice.
  const narrow = filters.filter((filter) => filter.passes.length && !isBroadband(filter))
  // A rated filter beats an unrated one, however faint.
  const brightness = (/** @type {Filter} */ filter) => signalShare(target, filter) ?? -1
  // The sort keeps wheel order between equals.
  const [top, ...others] = narrow.sort((a, b) => brightness(b) - brightness(a))
  if (!top) return broadband
  if (!top.passes.includes('sii')) return top

  const plain = others.find((filter) => !filter.passes.includes('sii'))
  if (!plain || signalShare(target, plain) === undefined) return top
  // The allowance lets a lead of exactly the margin count, which floating point can put a hair under.
  return brightness(top) - brightness(plain) < SII_MARGIN - 1e-9 ? plain : top
}
