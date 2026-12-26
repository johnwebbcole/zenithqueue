/** The person's own finished images, shrunk before they are kept on the device (D-34). */

/** The longest side kept: sharp enough on a phone or laptop, and small to store. */
export const OWN_IMAGE_SIDE = 1600

/**
 * @param {number} width
 * @param {number} height
 * @param {number} [side]  the longest side allowed
 * @returns {[number, number]} the size to keep, the same shape and never larger
 */
export function shrunkSize(width, height, side = OWN_IMAGE_SIDE) {
  const scale = Math.min(1, side / Math.max(width, height))
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))]
}
