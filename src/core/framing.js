/**
 * The camera's frame on the sky, turned to an angle. An angle is where the top of the frame points,
 * measured from north through east, so at 0° a wide frame has its long side east to west.
 */

/** @typedef {{ east: number, north: number, ra: number, dec: number }} Corner */

const RAD = Math.PI / 180
const ARCMIN_PER_RADIAN = 60 / RAD

/** A frame turned by 180° covers the same sky. */
const HALF_TURN = 180

/**
 * @param {number} degrees
 * @returns {number} the angle from 0 up to 180 that frames the same sky
 */
export function normalizeAngle(degrees) {
  return ((degrees % HALF_TURN) + HALF_TURN) % HALF_TURN
}

/**
 * The sky position `east` and `north` of a center, on the flat plane a camera records.
 * @returns {{ ra: number, dec: number }}
 */
function skyAt(/** @type {{ ra: number, dec: number }} */ { ra, dec }, /** @type {number} */ east, /** @type {number} */ north) {
  const x = east / ARCMIN_PER_RADIAN
  const y = north / ARCMIN_PER_RADIAN
  const d = dec * RAD
  const across = Math.cos(d) - y * Math.sin(d)
  return {
    ra: (((ra + Math.atan2(x, across) / RAD) % 360) + 360) % 360,
    dec: Math.atan2(Math.sin(d) + y * Math.cos(d), Math.hypot(x, across)) / RAD,
  }
}

/**
 * @param {{ ra: number, dec: number }} center  degrees
 * @param {[number, number]} frame  width and height in arcminutes
 * @param {number} angle  degrees
 * @returns {Corner[]} top left, top right, bottom right and bottom left as the camera sees them,
 *   with north up and east left at 0°. `east` and `north` are arcminutes from the center.
 */
export function frameCorners(center, [width, height], angle) {
  const sin = Math.sin(angle * RAD)
  const cos = Math.cos(angle * RAD)
  return [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ].map(([side = 0, end = 0]) => {
    // Along the frame's own axes first: its left is east at 0°.
    const left = (side * width) / 2
    const up = (end * height) / 2
    const east = left * cos + up * sin
    const north = up * cos - left * sin
    return { east, north, ...skyAt(center, east, north) }
  })
}

/**
 * The angle that lays the frame's long side along the target's.
 * @param {Pick<import('./target.js').Target, 'sizeArcmin' | 'angleDeg'>} target
 * @param {[number, number]} frame  width and height in arcminutes
 * @returns {number | null} null when the target is round or has no angle on record
 */
export function suggestedAngle({ sizeArcmin: [long, short], angleDeg }, [width, height]) {
  if (angleDeg === undefined || long === short) return null
  // At 0° a wide frame's long side lies at 90°.
  return normalizeAngle(angleDeg - (width >= height ? 90 : 0))
}

/**
 * The camera angle to set, in words.
 * @param {Pick<import('./target.js').Target, 'sizeArcmin' | 'angleDeg'>} target
 * @param {[number, number]} frame  width and height in arcminutes
 * @param {number} [saved]  the angle the person chose
 * @returns {string | null} null when none is saved or suggested
 */
export function cameraAngle(target, frame, saved) {
  if (saved !== undefined) return `${saved}°, as you set it (top of the frame, north through east)`
  const fits = suggestedAngle(target, frame)
  if (fits === null) return null
  return `${Math.round(fits) % HALF_TURN}°, to fit the long side at ${target.angleDeg}°, north through east`
}
