/**
 * What the made-up phones in the specs take from a real one: a picture shows where the phone was a
 * moment before it is read, and readings come 60 times a second.
 */

/** How old a picture is when it is read, in milliseconds. Not taken from the app, which must match it. */
export const PICTURE_AGE_MS = 35
/** Readings between one picture and the next, 200 ms later. */
export const READINGS_A_PICTURE = 12
/** The time between two readings, in milliseconds. */
export const READING_MS = 200 / READINGS_A_PICTURE

/** Headings are not wrapped, so that a turn through north is even. @typedef {{ t: number, heading: number, height: number }} Pose */

/**
 * @param {Pose[]} poses  oldest first, at least one
 * @param {number} t
 * @returns {{ heading: number, height: number }} where the phone was then, moving evenly from one to the
 *   next. It was still before the first and after the last.
 */
export function poseAt(poses, t) {
  const after = poses.find((pose) => pose.t >= t) ?? poses.at(-1)
  if (!after) throw new Error('No poses')
  const before = poses.findLast((pose) => pose.t < t) ?? after
  const share = after.t > before.t ? Math.min(1, (t - before.t) / (after.t - before.t)) : 1
  return {
    heading: before.heading + (after.heading - before.heading) * share,
    height: before.height + (after.height - before.height) * share,
  }
}
