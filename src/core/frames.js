/**
 * Frame counts switch the ASIAIR from one target to the next on time, since it has no stop time
 * for each (D-31). The allowances are guesses until they are measured, so each is passed in.
 */

/** The share of each exposure added for dithering and downloads. */
export const OVERHEAD = 0.08

/** Keeps a count that comes out whole from rounding down to one less. */
const SLACK = 1e-9

/**
 * @typedef {object} FrameAllowances
 * @property {number} subSec  seconds of one exposure
 * @property {number} setupMin  minutes to slew, center and focus
 * @property {number} overhead  the share of each exposure lost to dithering and downloads
 * @property {number} refocuses  how many times focus is run again during the block
 * @property {number} refocusMin  minutes each of those takes
 */

/**
 * @param {number} minutes  the length of the block
 * @param {FrameAllowances} allowances
 * @returns {number} the whole frames that fit
 */
export function frameCount(minutes, { subSec, setupMin, overhead, refocuses, refocusMin }) {
  const seconds = 60 * (minutes - setupMin - refocuses * refocusMin)
  return Math.max(0, Math.floor(seconds / (subSec * (1 + overhead)) + SLACK))
}

/**
 * Share whole things out by length, the leftovers going to the largest remainders.
 * @param {number} total
 * @param {number[]} lengths
 * @returns {number[]} one share for each length, adding up to the total
 */
export function spreadByLength(total, lengths) {
  const sum = lengths.reduce((a, b) => a + b, 0)
  const exact = lengths.map((length) => (total * length) / sum)
  const shares = exact.map(Math.floor)
  let left = total - shares.reduce((a, b) => a + b, 0)
  const byRemainder = exact
    .map((value, i) => ({ i, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder || a.i - b.i)
  for (const { i } of byRemainder) {
    if (left-- <= 0) break
    shares[i] = (shares[i] ?? 0) + 1
  }
  return shares
}

/**
 * The frames for each block of a night. One refocus is allowed for each full step of the expected
 * temperature drop, shared among the blocks by length.
 * @param {{ start: Date, end: Date }[]} blocks
 * @param {{
 *   subSec: number,
 *   dropC: number,
 *   rig: Pick<import('./gear.js').Rig, 'refocusEveryC' | 'refocusMin'>,
 *   setupMin: number,
 *   overhead: number,
 *   from?: Date | null,
 * }} options  `dropC` is the drop expected overnight, in °C. `from` is when a replan was made: a block
 *   that began earlier is counted from then, and any minutes since it began are taken off its setup.
 * @returns {{ frames: number, refocuses: number }[]} in the order of the blocks
 */
export function shotsFor(blocks, { subSec, dropC, rig, setupMin, overhead, from = null }) {
  const spent = blocks.map(({ start }) => (from && from > start ? (+from - +start) / 60_000 : 0))
  const lengths = blocks.map(({ start, end }, i) => (+end - +start) / 60_000 - (spent[i] ?? 0))
  const inNight = Math.max(0, Math.floor(dropC / rig.refocusEveryC + SLACK))
  const refocuses = spreadByLength(inNight, lengths)
  return lengths.map((minutes, i) => {
    const count = refocuses[i] ?? 0
    const setupLeft = Math.max(0, setupMin - (spent[i] ?? 0))
    const allowances = { subSec, setupMin: setupLeft, overhead, refocuses: count, refocusMin: rig.refocusMin }
    return { frames: frameCount(minutes, allowances), refocuses: count }
  })
}

/**
 * The wait the ASIAIR needs before each block, since it goes straight on when a target's frames
 * finish. The first block needs none: the plan's start time covers it.
 * @param {{ start: Date, end: Date }[]} blocks  in time order
 * @returns {number[]} whole minutes, one for each block
 */
export function waitMinutes(blocks) {
  return blocks.map(({ start }, i) => {
    const before = blocks[i - 1]
    return before ? Math.round((+start - +before.end) / 60_000) : 0
  })
}
