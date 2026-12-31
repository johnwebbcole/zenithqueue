/**
 * Pictures of made-up yards, drawn in code, for specs that need a camera frame. No photograph of a
 * real yard belongs in the repository (D-40). They show that the code does what was meant, and say
 * nothing about how well it does on a real sky.
 */

/** @typedef {[r: number, g: number, b: number]} Color  0 to 255. Above 255 is brighter than the camera can show. */
/** @typedef {(x: number, y: number) => Color} Paint  x and y in pixels from the top left corner */
/** @typedef {{ inside: (x: number, y: number) => boolean, paint: Paint }} Thing */
/**
 * @typedef {object} Scene
 * @property {number} [width]
 * @property {number} [height]
 * @property {Paint} sky
 * @property {Thing[]} [things]  in front of the sky, each hiding the ones before it
 * @property {number} [exposure]  1 is as painted
 * @property {Color} [balance]  what the camera multiplies red, green and blue by
 * @property {number} [falloff]  the share of light lost in the corners
 * @property {{ x: number, y: number, radius: number, reach: number, strength?: number }} [sun]  light
 *   added over everything: a disc, and a glow that fades to nothing `reach` pixels past its edge
 * @property {number} [noise]  standard deviation, in the same units as a color
 * @property {number} [seed]
 * @property {number} [looks]  how many each way are blended into a pixel. An edge falls on a whole
 *   number of them, so 2 can draw one at row 80.5 and not at 80.25
 */

/**
 * @param {number} seed
 * @returns {() => number} repeatable random numbers, 0 to 1 (mulberry32)
 */
export function randomFrom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * @param {() => number} random
 * @returns {number} normally distributed, standard deviation 1
 */
export const gaussian = (random) => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random())

/** Repeatable noise for one whole-numbered place, 0 to 1. */
function speck(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/**
 * Blotches `size` pixels across.
 * @param {number} x
 * @param {number} y
 * @param {number} size
 * @param {number} seed
 * @returns {number} 0 to 1, changing smoothly with x and y
 */
export function blotch(x, y, size, seed) {
  const [u, v] = [x / size, y / size]
  const [i, j] = [Math.floor(u), Math.floor(v)]
  const ease = (/** @type {number} */ t) => t * t * (3 - 2 * t)
  const [s, t] = [ease(u - i), ease(v - j)]
  const top = speck(i, j, seed) * (1 - s) + speck(i + 1, j, seed) * s
  const bottom = speck(i, j + 1, seed) * (1 - s) + speck(i + 1, j + 1, seed) * s
  return top * (1 - t) + bottom * t
}

/**
 * @param {Color} a
 * @param {Color} b
 * @param {number} share  of b, held between 0 and 1
 * @returns {Color}
 */
export function mix(a, b, share) {
  const t = Math.min(1, Math.max(0, share))
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

/**
 * @param {Color} color
 * @returns {Paint} the same everywhere
 */
export const flat = (color) => () => color

/**
 * Leaves: clumps of light and shade.
 * @param {Color} shade
 * @param {Color} light
 * @param {number} [seed]
 * @returns {Paint}
 */
export const leaves = (shade, light, seed = 1) => (x, y) =>
  mix(shade, light, 0.55 * blotch(x, y, 2, seed) + 0.45 * blotch(x, y, 9, seed + 1))

/**
 * A ragged treeline.
 * @param {number} row  its middle
 * @param {number} rise  how far it goes either side of that
 * @param {number} [seed]
 * @returns {(x: number) => number} the row of the treetops at x
 */
export const ragged = (row, rise, seed = 1) => (x) =>
  row + rise * (1.4 * (blotch(x, 0, 23, seed) - 0.5) + 0.6 * (blotch(x, 0, 5, seed + 1) - 0.5))

/**
 * @param {(x: number) => number} top  the row it starts at
 * @param {Paint} paint
 * @returns {Thing} everything below that row
 */
export const below = (top, paint) => ({ inside: (x, y) => y >= top(x), paint })

/**
 * @param {{ left: number, right: number, top: number, bottom?: number }} box
 * @param {Paint} paint
 * @returns {Thing}
 */
export const block = ({ left, right, top, bottom = Infinity }, paint) => ({
  inside: (x, y) => x >= left && x < right && y >= top && y < bottom,
  paint,
})

/**
 * @param {Scene} scene
 * @returns {{ data: Uint8ClampedArray, width: number, height: number }} an upright frame, as RGBA
 */
export function drawFrame({
  width = 120, height = 160, sky, things = [], exposure = 1, balance = [1, 1, 1], falloff = 0, sun, noise = 0, seed = 1, looks = 2,
}) {
  const random = randomFrom(seed)
  const front = things.toReversed()
  const data = new Uint8ClampedArray(width * height * 4)
  // Several looks at each pixel, so edges are blended as a lens and a shrunken frame blend them.
  const steps = Array.from({ length: looks }, (_, i) => (i + 0.5) / looks)
  for (let row = 0; row < height; row++) {
    for (let x = 0; x < width; x++) {
      /** @type {Color} */
      const sum = [0, 0, 0]
      for (const dy of steps) {
        for (const dx of steps) {
          const paint = front.find((thing) => thing.inside(x + dx, row + dy))?.paint ?? sky
          const color = paint(x + dx, row + dy)
          for (let c = 0; c < 3; c++) sum[c] = (sum[c] ?? 0) + (color[c] ?? 0) / looks ** 2
        }
      }
      let glow = 0
      if (sun) {
        const past = (Math.hypot(x + 0.5 - sun.x, row + 0.5 - sun.y) - sun.radius) / sun.reach
        glow = (sun.strength ?? 400) * (past <= 0 ? 1 : Math.max(0, 1 - past) ** 2)
      }
      const corner = Math.hypot((2 * x + 1) / width - 1, (2 * row + 1) / height - 1) / Math.SQRT2
      const light = exposure * (1 - falloff * corner * corner)
      for (let c = 0; c < 3; c++) {
        const grain = noise ? noise * gaussian(random) : 0
        data[(row * width + x) * 4 + c] = ((sum[c] ?? 0) + glow) * light * (balance[c] ?? 1) + grain
      }
      data[(row * width + x) * 4 + 3] = 255
    }
  }
  return { data, width, height }
}
