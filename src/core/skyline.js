/**
 * Where the sky stops in one camera picture (D-46). Pixels in, a row for each column out.
 *
 * It works in three passes, and leaves a column out (null) rather than guess:
 *
 * 1. The obvious line. Sky is bright and bluer than what grows or is built, so one dividing value,
 *    chosen per picture, splits most frames. It is then set again from the sky's own brightness at
 *    each place, because a sky pales toward the horizon and a lens darkens the corners.
 * 2. What is under that line. Leaves are rough or green, trees against the sky are far darker, and a
 *    sunlit roof is a warm color, which cloud in a blue sky isn't. A smooth, slightly darker patch may
 *    only be cloud.
 * 3. Fainter edges above that line. A long straight one is a wall or a roof. A soft one is cloud.
 *    What is neither can't be told.
 *
 * Brightness is compared in stops (log2 of the pixel value), where a change of exposure or of white
 * balance adds nearly the same to every pixel, so it hardly moves anything.
 *
 * Then, on its own, it looks for bare trees: a net of twigs with sky between them, which none of that
 * takes for solid. Where one stands over the line, the line goes along the top of it.
 *
 * What it can't do: a wall or roof that matches the sky behind it leaves no edge in the picture, so
 * the line falls to whatever is below it.
 */

/** @typedef {{ data: ArrayLike<number>, width: number, height: number }} Frame  RGBA, from the top left, upright */
/** @typedef {{ rows: (number | null)[], sure: number, why: 'dark' | 'glare' | null }} Skyline */
/** Running totals from the top left corner, so any box is added up in four steps. @typedef {Float64Array} Totals */
/**
 * @typedef {object} Picture
 * @property {number} width
 * @property {number} height
 * @property {Float32Array[]} stops  red, green and blue, in stops
 * @property {Float32Array} score  higher is more like sky
 * @property {Totals} scoreSum
 * @property {Totals[]} stopSums
 * @property {Totals} roughSum  of how far each pixel is from those around it, squared
 */
/** @typedef {[r: number, g: number, b: number]} Change  in stops, from above an edge to below it */
/** @typedef {{ x: number, row: number, change: Change, blur: number, sharp: number, own: boolean }} Edge  `sharp` is the share of the change within two rows. `blur` is how many rows noise may have moved it. `own` is whether its own column shows it, not only those beside it */

/** @typedef {{ edge: Edge, crooked: number, long: boolean }} WeighedEdge  `crooked` is 1 or less for an edge that was built, and Infinity for one nothing like it */

/** Added to a pixel value before taking its log, so noise in the shadows doesn't count for much. */
const LIFT = 8
/** How much a pixel greener than it is blue loses, per stop. Pale leaves can be as bright as a deep blue sky. */
const GREEN_WEIGHT = 0.5

/** A picture whose brightest twentieth is below this value, of 255, is night or a covered lens. */
const DARK_VALUE = 40

/** Rows looked at together to decide where sky stops. About 3° in a frame 160 pixels high. */
const WINDOW_ROWS = 8
/** Columns either side looked at with them, so that one twig is not a skyline. */
const WINDOW_SIDE = 2
/** The share of that window that is not sky, where the line is drawn. A choice, not a measurement. */
const SOLID_SHARE = 0.5
/** Dividing values tried for the first split. */
const SPLITS = 16
/** How far below the sky's own brightness the dividing line may be, in stops. */
const DIVIDE = { least: 0.3, most: 0.8 }
/** A drop of this many stops at the line counts in full when comparing splits. */
const FULL_DROP = 1

/** Rows compared either side of an edge. */
const EDGE_ROWS = 5
/** Columns either side averaged with them, along each of these slopes, so that a faint roof shows. */
const EDGE_SIDE = 3
const SLOPES = [0, 0.45, -0.45, 1, -1]
/** The least drop, in stops, for something to be darker than the sky at all. */
const LEAST_DROP = 0.3
/** Sky does not darken by more than this many stops on its way down. */
const SKY_FADE = 0.8
/** No cloud is this much darker than the sky beside it, in stops. */
const NOT_CLOUD_DROP = 1.4
/** Roughness, in stops, that shows it isn't sky. */
const ROUGH = 0.16
/** Greenness, in stops, that would. It adds to roughness. */
const GREEN = 0.22
/** On its own it only casts doubt: a camera can turn a dusk sky green. */
const GREEN_ALONE = 0.8
/** One pixel counts for no more than this, in stops, or a few on a wire would make sky look rough. */
const ROUGHEST = 0.4
/** The mean of the smaller squared difference, for noise of variance 1. */
const MIN_OF_TWO = 0.79
/** Between this share of that and all of it, it can't be told. */
const MAYBE_GROUND = 0.75
/** At a real edge this share of the change is within two rows. Glare and haze spread it out. */
const SHARP_SHARE = 0.65

/** The smallest change that counts as an edge above the line, in stops: about 2% of the light. */
const FAINT_EDGE = 0.03
/** And the least it must stand above the picture's own noise. */
const EDGE_NOISE = 5
/** What is left of a change once a later one undoes it, as sky does under a cloud. */
const UNDONE = 0.4
/** Bluer than red by this many stops is clear sky, unless it is much darker than what is above it. */
const CLEAR_BLUE = 0.5
/** Redder than blue by this many stops is a warm color. Under a clear blue sky, cloud is white, gray or bluish. */
const WARM = 0.1
/** Unless it is lit by a low sun. Then it is redder than the sky by more than this many stops, as few roofs are. */
const SUNSET = 0.2
/** Fewer columns than this are noise, or nothing worth a mention. */
const SHORT_EDGE = 6
/** Brighter than what is above it by this many stops, it is sky under a dark cloud. Snow is not. */
const FAR_BRIGHTER = 0.5
/** An uneven edge that noise may have moved by more rows than this is only an unevenness in the cloud. */
const UNPLACED = 0.6
/** Pixels this close to the sky above, in stops, in this share of what is under an edge, are that sky. */
const SAME_SKY = 0.12
const THROUGH_SHARE = 0.2
/** An edge too faint to see for this many columns still carries on. */
const EDGE_GAP = 5
/** An edge as long as this many columns, and this close to straight in rows, was built. */
const STRAIGHT = { columns: 20, within: 0.25, sharp: 0.75 }
/** Without a corner to show it is a wall, that takes this many columns in one line. */
const NO_CORNER = 40
/** A gap this narrow, in columns, between edges that can't be told can't be either. */
const DOUBT = 8
/** Columns left out past the end of a wall's edge that has no corner there. */
const FADE = 10
/** Straighter than most cloud, but not enough to say so, is within this many times that. */
const NEARLY = 2.5
/** A bright edge running on for this many columns may be a snowy hill instead of a cloud. */
const LONG_EDGE = 40

/**
 * A pixel this much darker, in stops, than something on both sides of it may be a twig: left and right,
 * or above and below, within so many pixels. An edge or a shaded cloud is brighter on one side only.
 */
const TWIG = { drop: 0.1, reach: 4 }
/** Unless noise could do it: the brightest of so many is 2 or 3 deviations up, and it may be 2 down. */
const TWIG_NOISE = 5
/** Noise is measured in squares this wide, in pixels, and the smoothest fifth of them show it alone. */
const NOISE_TILE = 10
/**
 * A bare tree is where at least this share of the pixels are twigs, over so many rows and so many
 * columns either side: about 6° by 3° in a frame 160 high. The share is a choice, not a measurement.
 * The same must hold for the lower half alone: a solid edge, a wire or a speck of glare is ringed by
 * such pixels too, but only for as many rows as they reach.
 */
const CROWN = { share: 0.3, rows: 16, side: 4 }
/** Its top is the first few rows of that with the same share, closer to the column itself. */
const CROWN_TOP = { rows: 3, side: 2 }
/** A line within this many rows under its top is the same edge, and better placed. */
const CROWN_NEAR = 6

/** A pixel with every channel at least this is blown out. */
const BLOWN = 250
/** The least share of the picture that a blown-out patch must cover to be the sun. */
const SUN_SHARE = 0.004
/** Sky brighter than this, of 255, has nothing left for the sun to outshine. */
const WHITE_SKY = 225
/** A patch covering more than this share of the picture spoils all of it. */
const GLARE_SHARE = 0.3

/** A column this many rows from the nearest others on both sides is dropped. */
const LONELY_ROWS = 10

/** @param {number[]} values  @returns {number} NaN when there are none */
function median(values) {
  const sorted = values.toSorted((a, b) => a - b)
  return sorted[sorted.length >> 1] ?? NaN
}

/** @param {Change} change  @returns {number} the most any channel changes by */
const sizeOf = (change) => Math.max(...change.map(Math.abs))

/**
 * @param {ArrayLike<number>} values
 * @param {number} width
 * @param {number} height
 * @returns {Totals}
 */
function totals(values, width, height) {
  const sums = new Float64Array((width + 1) * (height + 1))
  for (let y = 0; y < height; y++) {
    let row = 0
    for (let x = 0; x < width; x++) {
      row += values[y * width + x] ?? 0
      sums[(y + 1) * (width + 1) + x + 1] = (sums[y * (width + 1) + x + 1] ?? 0) + row
    }
  }
  return sums
}

/**
 * @param {{ width: number, height: number }} size
 * @param {Totals} sums
 * @param {number} x0  first column
 * @param {number} y0  first row
 * @param {number} x1  one past the last column
 * @param {number} y1  one past the last row
 * @returns {number} the mean over the part of the box inside the picture, or 0 for none of it
 */
function mean({ width, height }, sums, x0, y0, x1, y1) {
  const [left, right] = [Math.max(0, x0), Math.min(width, x1)]
  const [top, bottom] = [Math.max(0, y0), Math.min(height, y1)]
  if (right <= left || bottom <= top) return 0
  const w = width + 1
  const sum = (sums[bottom * w + right] ?? 0) - (sums[top * w + right] ?? 0) - (sums[bottom * w + left] ?? 0) + (sums[top * w + left] ?? 0)
  return sum / ((right - left) * (bottom - top))
}

/**
 * @param {Frame} frame
 * @returns {Picture}
 */
function measure({ data, width, height }) {
  const count = width * height
  const table = Float32Array.from({ length: 256 }, (_, value) => Math.log2(value + LIFT))
  const stops = [0, 1, 2].map(() => new Float32Array(count))
  const [red = new Float32Array(), green = red, blue = red] = stops
  const score = new Float32Array(count)
  const rough = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const [g, b] = [(table[data[i * 4 + 1] ?? 0] ?? 0), (table[data[i * 4 + 2] ?? 0] ?? 0)]
    red[i] = (table[data[i * 4] ?? 0] ?? 0)
    green[i] = g
    blue[i] = b
    score[i] = b - GREEN_WEIGHT * Math.max(0, g - b)
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const across = (green[x < 2 ? i + 2 : i - 2] ?? 0) + (green[x > width - 3 ? i - 2 : i + 2] ?? 0)
      const down = (green[y < 2 ? i + 2 * width : i - 2 * width] ?? 0) + (green[y > height - 3 ? i - 2 * width : i + 2 * width] ?? 0)
      // The smaller of the two ways, so that a wire or the side of a wall isn't rough. Scaled so that
      // for plain noise it comes to the variance of the pixels.
      const least = Math.min(Math.abs((green[i] ?? 0) - across / 2), Math.abs((green[i] ?? 0) - down / 2))
      rough[i] = Math.min(ROUGHEST, least) ** 2 / MIN_OF_TWO
    }
  }
  return {
    width,
    height,
    stops,
    score,
    scoreSum: totals(score, width, height),
    stopSums: stops.map((values) => totals(values, width, height)),
    roughSum: totals(rough, width, height),
  }
}

/**
 * The first row, going down, where the window around it is solid enough.
 * @param {Picture} picture
 * @param {(x: number, y: number, score: number) => boolean} isGround
 * @returns {{ rows: number[], ground: Totals }} `height` for a column that is sky all the way down
 */
function drawLine(picture, isGround) {
  const { width, height, score } = picture
  const mask = new Uint8Array(width * height)
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) mask[i] = isGround(x, y, score[i] ?? 0) ? 1 : 0
  }
  const ground = totals(mask, width, height)
  const half = WINDOW_ROWS / 2
  const rows = Array.from({ length: width }, (_, x) => {
    let y = 0
    while (y < height && mean(picture, ground, x - WINDOW_SIDE, y - half, x + WINDOW_SIDE + 1, y + half) < SOLID_SHARE) y++
    return y
  })
  return { rows, ground }
}

/**
 * How much less like sky it is below a row than above it, in stops.
 * @param {Picture} picture
 * @param {number} x
 * @param {number} y
 * @param {number} [rows]  how many to compare on each side
 */
const dropAt = (picture, x, y, rows = EDGE_ROWS) =>
  mean(picture, picture.scoreSum, x - 1, y - rows, x + 2, y) - mean(picture, picture.scoreSum, x - 1, y, x + 2, y + rows)

/**
 * The dividing value whose line has the sharpest drop along it. A split by the spread of values alone
 * (Otsu's) cuts a plain sky in half, and misses a thin strip of trees.
 * @param {Picture} picture
 * @returns {number[]} rows
 */
function firstLine(picture) {
  const { width, height, score } = picture
  const sorted = score.filter((_, i) => i % 7 === 0).sort()
  const [low, high] = [sorted[Math.floor(sorted.length * 0.01)] ?? 0, sorted[Math.floor(sorted.length * 0.99)] ?? 0]
  let best = { rows: Array.from({ length: width }, () => height), worth: 0 }
  for (let i = SPLITS; i > 0; i--) {
    const value = low + ((high - low) * i) / (SPLITS + 1)
    const { rows } = drawLine(picture, (_x, _y, s) => s < value)
    const worth = rows.reduce((sum, y, x) => {
      const drop = y > 0 && y < height ? dropAt(picture, x, y) : 0
      return sum + (drop < LEAST_DROP ? 0 : Math.min(FULL_DROP, drop))
    }, 0)
    // The highest line wins a near tie: the tops of the trees, not the shade under them.
    if (worth > best.worth * 1.1) best = { rows, worth }
  }
  return best.rows
}

/**
 * Least squares by elimination.
 * @param {number[][]} m  rows of the normal equations, each with its answer last
 * @returns {number[]}
 */
function solve(m) {
  const n = m.length
  for (let i = 0; i < n; i++) {
    const pivot = m[i] ?? []
    for (let j = 0; j < n; j++) {
      const row = m[j] ?? []
      if (j === i) continue
      const by = (row[i] ?? 0) / (pivot[i] ?? 0)
      for (let k = i; k <= n; k++) row[k] = (row[k] ?? 0) - by * (pivot[k] ?? 0)
    }
  }
  return m.map((row, i) => (row[n] ?? 0) / (row[i] ?? 0))
}

/**
 * The sky's score as a smooth curve over the picture: paler low down, darker in the corners.
 * @param {Picture} picture
 * @param {number[]} rows  where sky stops
 * @returns {((x: number, y: number) => number) | null} null when there is too little sky
 */
function fitSky({ width, height, score }, rows) {
  const terms = (/** @type {number} */ x, /** @type {number} */ y) => {
    const [u, v] = [(2 * x) / width - 1, (2 * y) / height - 1]
    return [1, u, v, u * u, u * v, v * v]
  }
  const m = Array.from({ length: 6 }, () => new Array(7).fill(0))
  let count = 0
  for (let x = 0; x < width; x += 2) {
    // Not the last rows before the line, which are part tree.
    for (let y = 0; y < (rows[x] ?? 0) - 2; y += 2) {
      const t = terms(x, y)
      const s = score[y * width + x] ?? 0
      t.forEach((a, i) => {
        const row = m[i] ?? []
        for (let j = 0; j < 6; j++) row[j] += a * (t[j] ?? 0)
        row[6] += a * s
      })
      count++
    }
  }
  if (count < 40) return null
  // Hold the curve back where a strip of sky says little about it.
  m.forEach((row, i) => {
    if (i) row[i] += 0.002 * count
  })
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = solve(m)
  return (x, y) => {
    const [u, v] = [(2 * x) / width - 1, (2 * y) / height - 1]
    return a + b * u + c * v + d * u * u + e * u * v + f * v * v
  }
}

/**
 * The line again, dividing each place by the sky's own brightness there.
 * @param {Picture} picture
 * @param {number[]} rows
 * @returns {{ rows: number[], ground: Totals }}
 */
function refine(picture, rows) {
  const { width, height } = picture
  const sky = fitSky(picture, rows)
  if (!sky) return drawLine(picture, (x, y) => y >= (rows[x] ?? 0))
  const drops = rows.flatMap((y, x) =>
    y > 0 && y < height - 2 ? [sky(x, y) - mean(picture, picture.scoreSum, x - 1, y + 1, x + 2, y + 1 + WINDOW_ROWS)] : [],
  )
  const drop = drops.length ? median(drops) / 2 : DIVIDE.most
  const by = Math.min(DIVIDE.most, Math.max(DIVIDE.least, drop))
  // Below the old line the curve is a guess, so it is held at its value there.
  const held = rows.map((y, x) => sky(x, y))
  return drawLine(picture, (x, y, s) => s < (y < (rows[x] ?? 0) ? sky(x, y) : (held[x] ?? 0)) - by)
}

/**
 * How little a patch looks like sky, from its roughness and its color.
 * @param {Picture} picture
 * @param {number} x
 * @param {number} top
 * @param {number} bottom
 * @param {number} [side]  columns either side
 * @returns {number} 1 or more is not sky
 */
function groundness(picture, x, top, bottom, side = WINDOW_SIDE) {
  const box = /** @type {const} */ ([x - side, top, x + side + 1, bottom])
  const [r = 0, g = 0, b = 0] = picture.stopSums.map((sums) => mean(picture, sums, ...box))
  // Greener than blue, and at least as green as red: a warm evening sky is redder than it is green.
  const green = Math.max(0, Math.min(g - r + 0.1, g - b))
  return Math.sqrt(mean(picture, picture.roughSum, ...box)) / ROUGH + Math.min(GREEN_ALONE, green / GREEN)
}

/**
 * Changes down each column above the line, topmost first. A steady ramp, as toward the horizon, is
 * not a change.
 * @param {Picture} picture
 * @param {number[]} bottoms  the line
 * @returns {Edge[][]} for each column
 */
function edgesAbove(picture, bottoms) {
  const { width, height, stops, stopSums, roughSum } = picture
  // Totals down each column, so that a box can lean.
  const down = stops.map((values) => {
    const sums = new Float32Array(width * (height + 1))
    for (let i = 0; i < width * height; i++) sums[i + width] = (sums[i] ?? 0) + (values[i] ?? 0)
    return sums
  })
  /** The rows below y less the rows above it, added up, in one column of one channel. */
  const fold = (/** @type {Float32Array} */ sums, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ rows) =>
    (sums[(y + rows) * width + x] ?? 0) - 2 * (sums[y * width + x] ?? 0) + (sums[(y - rows) * width + x] ?? 0)
  // Most of the time goes here, so it is worked out once for all the slopes.
  const folds = down.map((sums) => {
    const values = new Float32Array(width * (height + 1))
    for (let y = EDGE_ROWS; y <= height - EDGE_ROWS; y++) {
      for (let x = 0; x < width; x++) values[y * width + x] = fold(sums, x, y, EDGE_ROWS)
    }
    return values
  })
  /** Below less above in a leaning box around one place. */
  const step = (/** @type {number} */ c, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ rows, /** @type {number} */ slope, /** @type {number} */ side) => {
    let [sum, count] = [0, 0]
    for (let d = -side; d <= side; d++) {
      const row = y + Math.round(d * slope)
      if (x + d < 0 || x + d >= width || row < rows || row + rows > height) continue
      sum += fold(down[c] ?? new Float32Array(), x + d, row, rows)
      count++
    }
    return count ? sum / (count * rows) : 0
  }
  /** The level in a leaning box that starts at a row. */
  const level = (/** @type {number} */ c, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ slope) => {
    let [sum, count] = [0, 0]
    for (let d = -EDGE_SIDE; d <= EDGE_SIDE; d++) {
      const row = y + Math.round(d * slope)
      if (x + d < 0 || x + d >= width || row < 0 || row + EDGE_ROWS > height) continue
      const sums = down[c] ?? new Float32Array()
      sum += (sums[(row + EDGE_ROWS) * width + x + d] ?? 0) - (sums[row * width + x + d] ?? 0)
      count++
    }
    return count ? sum / (count * EDGE_ROWS) : 0
  }
  /** The noise in such a box, from the roughness of green: darker channels are noisier. */
  const noiseAt = (/** @type {number} */ x, /** @type {number} */ y) => {
    const box = /** @type {const} */ ([x - EDGE_SIDE, y - EDGE_ROWS, x + EDGE_SIDE + 1, y + EDGE_ROWS])
    const levels = stopSums.map((sums) => mean(picture, sums, ...box))
    const each = Math.sqrt((mean(picture, roughSum, ...box) * 3) / ((2 * EDGE_SIDE + 1) * EDGE_ROWS))
    return each * 2 ** ((levels[1] ?? 0) - Math.min(...levels))
  }

  const steps = folds.map(() => new Float32Array(height + 1))
  const counts = new Uint8Array(height + 1)
  // For each row, the slope with the largest change: that change, and the ramp taken off it.
  const sizes = new Float32Array(height + 1)
  const slopes = new Float32Array(height + 1)
  const changes = folds.map(() => new Float32Array(height + 1))
  const ramps = folds.map(() => new Float32Array(height + 1))

  return bottoms.map((bottom, x) => {
    const end = bottom - EDGE_ROWS
    if (end < EDGE_ROWS) return []
    sizes.fill(0)
    for (const slope of SLOPES) {
      // Clear of the trees in the columns beside it too.
      let last = end
      for (let d = -EDGE_SIDE; d <= EDGE_SIDE; d++) {
        last = Math.min(last, (bottoms[x + d] ?? height) - EDGE_ROWS - Math.round(d * slope))
      }
      counts.fill(0)
      for (const values of steps) values.fill(0)
      for (let d = Math.max(-EDGE_SIDE, -x); d <= Math.min(EDGE_SIDE, width - 1 - x); d++) {
        const lean = Math.round(d * slope)
        const [from, to] = [Math.max(EDGE_ROWS, EDGE_ROWS - lean), Math.min(last, height - EDGE_ROWS - lean)]
        for (let y = from; y <= to; y++) counts[y] = (counts[y] ?? 0) + 1
        folds.forEach((values, c) => {
          const sums = steps[c] ?? new Float32Array()
          for (let y = from, i = (from + lean) * width + x + d; y <= to; y++, i += width) sums[y] = (sums[y] ?? 0) + (values[i] ?? 0)
        })
      }
      for (let y = EDGE_ROWS; y <= last; y++) {
        for (const values of steps) values[y] = (values[y] ?? 0) / ((counts[y] ?? 0) * EDGE_ROWS)
      }
      const above = (/** @type {number} */ y) => (y - EDGE_ROWS >= EDGE_ROWS ? y - EDGE_ROWS : y + EDGE_ROWS)
      const under = (/** @type {number} */ y) => (y + EDGE_ROWS <= last ? y + EDGE_ROWS : y - EDGE_ROWS)
      /** Only a ramp that runs on past both sides is taken off. */
      const rampAt = (/** @type {Float32Array} */ values, /** @type {number} */ y) => {
        const [here, before, after] = [values[y] ?? 0, values[above(y)] ?? 0, values[under(y)] ?? 0]
        return before * after > 0 && before * here > 0 ? Math.min(Math.abs(before), Math.abs(after)) * Math.sign(here) : 0
      }
      for (let y = EDGE_ROWS; y <= last; y++) {
        let size = 0
        for (const values of steps) size = Math.max(size, Math.abs((values[y] ?? 0) - rampAt(values, y)))
        if (size <= (sizes[y] ?? 0)) continue
        sizes[y] = size
        slopes[y] = slope
        for (let c = 0; c < steps.length; c++) {
          const values = steps[c] ?? new Float32Array()
          const [ramp, change] = [ramps[c], changes[c]]
          if (ramp) ramp[y] = rampAt(values, y)
          if (change) change[y] = (values[y] ?? 0) - rampAt(values, y)
        }
      }
    }
    /** @type {Edge[]} */
    const edges = []
    for (let y = EDGE_ROWS; y <= end; y++) {
      const size = sizes[y] ?? 0
      if (size < FAINT_EDGE) continue
      let peak = true
      for (let d = 1; d <= EDGE_ROWS && peak; d++) peak = (sizes[y - d] ?? 0) < size && (sizes[y + d] ?? 0) <= size
      if (!peak) continue
      const noise = noiseAt(x, y)
      if (size < EDGE_NOISE * noise) continue
      const change = /** @type {Change} */ (changes.map((values) => values[y] ?? 0))
      const sizeIn = change.map(Math.abs)
      const c = sizeIn.indexOf(Math.max(...sizeIn))
      const [ramp, slope] = [(ramps[c] ?? [])[y] ?? 0, slopes[y] ?? 0]
      // A wire is there on one side only for a few rows: past it, or before it, is the same sky.
      const beyond = (/** @type {number} */ from, /** @type {number} */ to) => Math.abs(level(c, x, to, slope) - level(c, x, from, slope))
      if (y >= 2 * EDGE_ROWS && beyond(y - 2 * EDGE_ROWS, y) < UNDONE * size) continue
      if (y + EDGE_ROWS <= end && beyond(y - EDGE_ROWS, y + EDGE_ROWS) < UNDONE * size) continue
      const [before, after] = [sizes[y - 1] ?? 0, sizes[y + 1] ?? 0]
      edges.push({
        x,
        row: y + (0.5 * (after - before)) / Math.max(1e-6, size - Math.min(before, after)),
        change,
        blur: (EDGE_ROWS * noise) / size,
        sharp: Math.abs(step(c, x, y, 2, slope, EDGE_SIDE) - (ramp * 2) / EDGE_ROWS) / size,
        own: Math.abs(step(c, x, y, EDGE_ROWS, slope, 1) - ramp) > 0.5 * size,
      })
    }
    return edges
  })
}

/**
 * Join edges that carry on from column to column with the same change across them.
 * @param {Edge[][]} columns
 * @returns {Edge[][]}
 */
function joinEdges(columns) {
  /** @type {Edge[][]} */
  const done = []
  /** @type {Edge[][]} */
  let open = []
  const agree = (/** @type {Change} */ a, /** @type {Change} */ b) => a.reduce((sum, v, i) => sum + v * (b[i] ?? 0), 0) > 0
  columns.forEach((edges, x) => {
    const free = new Set(edges)
    /** @type {Edge[][]} */
    const next = []
    for (const chain of open) {
      const last = /** @type {Edge} */ (chain.at(-1))
      const match = [...free].find((edge) => Math.abs(edge.row - last.row) <= 1 + x - last.x && agree(edge.change, last.change))
      if (match) {
        for (let gap = last.x + 1; gap < x; gap++) {
          chain.push({ ...last, x: gap, row: last.row + ((match.row - last.row) * (gap - last.x)) / (x - last.x) })
        }
        chain.push(match)
        free.delete(match)
      }
      if (match || x - last.x <= EDGE_GAP) next.push(chain)
      else done.push(chain)
    }
    for (const edge of free) next.push([edge])
    open = next
  })
  // The average reaches past the corner of a wall, so each end goes back to the last column that has
  // the edge itself.
  return [...done, ...open].filter(({ length }) => length >= SHORT_EDGE).map((chain) => {
    // One column's sharpness is mostly noise at a faint edge.
    const smooth = chain.map((edge, i) => {
      const near = chain.slice(Math.max(0, i - 4), i + 5)
      return { ...edge, sharp: near.reduce((sum, { sharp }) => sum + sharp, 0) / near.length }
    })
    return smooth.slice(smooth.findIndex((e) => e.own), smooth.findLastIndex((e) => e.own) + 1)
  })
}

/**
 * Whether the sky above an edge shows through what is under it, as it does between bare twigs.
 * @param {Picture} picture
 * @param {number} x
 * @param {number} row  the edge
 * @param {number} bottom
 */
function seesThrough(picture, x, row, bottom) {
  const { width, height, stops, stopSums } = picture
  const [left, right] = [Math.max(0, x - EDGE_SIDE), Math.min(width, x + EDGE_SIDE + 1)]
  const above = stopSums.map((sums) => mean(picture, sums, left, Math.max(0, row - 2 * EDGE_ROWS), right, row - EDGE_ROWS + 1))
  let [same, all] = [0, 0]
  for (let y = row + 2; y < Math.min(height, bottom, row + 2 + WINDOW_ROWS); y++) {
    for (let i = y * width + left; i < y * width + right; i++) {
      all++
      if (stops.every((values, c) => Math.abs((values[i] ?? 0) - (above[c] ?? 0)) < SAME_SKY)) same++
    }
  }
  return same > THROUGH_SHARE * all
}

/**
 * Whether an edge ends as a wall does, in an upright side that goes on down with the same change
 * across it. The end of a cloud curves away.
 * @param {Picture} picture
 * @param {number[]} bottoms  the line
 * @param {Edge | undefined} end
 * @param {1 | -1} way  the side the edge ends on: 1 is right
 */
function hasCorner(picture, bottoms, end, way) {
  if (!end) return false
  const box = (/** @type {number} */ near) => {
    const x = end.x + way * near
    return { from: Math.min(x, x + 2 * way), to: Math.max(x, x + 2 * way) + 1 }
  }
  const [inside, outside] = [box(-3), box(2)]
  if (outside.from < 0 || outside.to > picture.width) return false
  const top = Math.round(end.row) + 3
  const bottom = Math.min(...bottoms.slice(inside.from, inside.to), ...bottoms.slice(outside.from, outside.to)) - 2
  const boxes = Math.floor((bottom - top) / EDGE_ROWS)
  const size = end.change.reduce((sum, v) => sum + v * v, 0)
  let alike = 0
  for (let i = 0; i < boxes; i++) {
    const [y0, y1] = [top + i * EDGE_ROWS, top + (i + 1) * EDGE_ROWS]
    const along = picture.stopSums.reduce(
      (sum, sums, c) =>
        sum + (end.change[c] ?? 0) * (mean(picture, sums, inside.from, y0, inside.to, y1) - mean(picture, sums, outside.from, y0, outside.to, y1)),
      0,
    )
    if (along > 0.5 * size) alike++
  }
  return boxes >= 2 && alike >= 0.9 * boxes
}

/**
 * The edges in a column that nothing below them undoes. Sky shows again under a cloud, a wire or a
 * vapor trail, and not under a wall.
 * @param {Picture} picture
 * @param {WeighedEdge[]} edges  topmost first
 * @param {number} bottom  the line
 * @returns {WeighedEdge[]}
 */
function lastingEdges(picture, edges, bottom) {
  let kept = 0
  let sum = [0, 0, 0]
  let most = 0
  edges.forEach(({ edge, crooked }, i) => {
    sum = sum.map((v, c) => v + (edge.change[c] ?? 0))
    most = Math.max(most, ...edge.change.map(Math.abs))
    const next = edges[i + 1]?.edge.row ?? bottom
    const [from, to] = [Math.round(edge.row) + 1, Math.max(Math.round(edge.row) + 2, Math.round(next) - 1)]
    const [red = 0, , blue = 0] = picture.stopSums.map((sums) => mean(picture, sums, edge.x - 1, from, edge.x + 2, to))
    // Walls can be blue, or bright against a dusk sky, so neither says anything about a built edge.
    // Far hills are blue too, but darker and less blue than the sky over them.
    const hazy = (sum[2] ?? 0) < -FAINT_EDGE && (sum[2] ?? 0) - (sum[0] ?? 0) < -0.1
    const clear =
      (crooked > 1 && blue - red > CLEAR_BLUE && !hazy && (sum[2] ?? 0) > -LEAST_DROP) ||
      (crooked > NEARLY && (sum[2] ?? 0) > FAR_BRIGHTER)
    if (!clear && Math.max(...sum.map(Math.abs)) > UNDONE * most) return
    kept = i + 1
    sum = [0, 0, 0]
    most = 0
  })
  return edges.slice(kept)
}

/**
 * Take the line on past dark clouds: smooth patches with sky under them.
 * @param {Picture} picture
 * @param {{ rows: number[], ground: Totals }} line
 * @returns {number[]}
 */
function passClouds(picture, { rows, ground }) {
  const { height } = picture
  const solid = (/** @type {number} */ x, /** @type {number} */ from, /** @type {number} */ to) =>
    mean(picture, ground, x - WINDOW_SIDE, from, x + WINDOW_SIDE + 1, to)
  return rows.map((first, x) => {
    let row = first
    while (row > 0 && row < height && !isGroundBelow(picture, x, row)) {
      let y = row + 1
      while (y + WINDOW_ROWS <= height && solid(x, y, y + WINDOW_ROWS) > 0.1) y++
      if (y + WINDOW_ROWS > height || groundness(picture, x, row + 2, Math.max(row + 3, y - 1)) >= MAYBE_GROUND) return row
      while (y < height && solid(x, y - WINDOW_ROWS / 2, y + WINDOW_ROWS / 2) < SOLID_SHARE) y++
      row = y
    }
    return row
  })
}

/**
 * @param {Edge[]} chain
 * @param {number} [n]  how long a stretch, in columns
 * @returns {number[]} for each edge, the straightest long stretch it is in: 1 or less was built
 */
function straightParts(chain, n = STRAIGHT.columns) {
  const parts = chain.map(() => Infinity)
  for (let from = 0; from + n <= chain.length; from++) {
    const stretch = chain.slice(from, from + n)
    const middle = (n - 1) / 2
    const average = stretch.reduce((sum, { row }) => sum + row, 0) / n
    const slope = stretch.reduce((sum, { row }, i) => sum + (i - middle) * row, 0) / ((n * (n * n - 1)) / 12)
    const off = Math.sqrt(stretch.reduce((sum, { row }, i) => sum + (row - average - slope * (i - middle)) ** 2, 0) / n)
    if (stretch.reduce((sum, { sharp }) => sum + sharp, 0) / n < STRAIGHT.sharp) continue
    const allowed = STRAIGHT.within + stretch.reduce((sum, { blur }) => sum + blur, 0) / n
    for (let i = from; i < from + n; i++) parts[i] = Math.min(parts[i] ?? Infinity, off / allowed)
  }
  return parts
}

/**
 * Every edge above the line that could matter, and what it could be.
 * @param {Picture} picture
 * @param {number[]} passed  the line
 * @returns {{ above: WeighedEdge[][], faded: Set<number> }} the edges in each column, topmost first,
 *   and the columns just past the end of a wall's edge
 */
function weighEdges(picture, passed) {
  /** @type {WeighedEdge[][]} */
  const above = passed.map(() => [])
  /** @type {Set<number>} */
  const faded = new Set()
  for (const chain of joinEdges(edgesAbove(picture, passed))) {
    const through = chain.filter(
      ({ x, row, change }) => sizeOf(change) > SAME_SKY && seesThrough(picture, x, Math.round(row), passed[x] ?? 0),
    )
    // A clear change that is still hard to place has a tangle round it.
    const tangled = chain.filter(({ change, blur }) => blur > UNPLACED && sizeOf(change) > SAME_SKY)
    const rough = tangled.filter(({ x, row }) => groundness(picture, x, Math.round(row) + 1, Math.round(row) + 1 + WINDOW_ROWS) >= 1)
    // The tips of twigs, not the top of anything solid.
    if (rough.length > chain.length / 2) continue
    if (through.length > chain.length / (chain.length < STRAIGHT.columns ? 4 : 2)) continue
    const parts = straightParts(chain)
    const lined = parts.filter((crooked) => crooked <= 1).length
    // A cloud may be straight for a while. A wall is straight all along, and ends at a corner.
    const built =
      lined >= 0.8 * chain.length &&
      tangled.length < chain.length / 2 &&
      (straightParts(chain, NO_CORNER).some((crooked) => crooked <= 1) ||
        hasCorner(picture, passed, chain[0], -1) ||
        hasCorner(picture, passed, chain.at(-1), 1))
    // Where a wall's edge fades out with no corner, the wall may go on.
    for (const way of built ? /** @type {const} */ ([-1, 1]) : []) {
      const end = way < 0 ? chain[0] : chain.at(-1)
      if (!end || hasCorner(picture, passed, end, way)) continue
      for (let i = 1; i <= FADE; i++) if ((passed[end.x + way * i] ?? 0) > end.row + WINDOW_ROWS) faded.add(end.x + way * i)
    }
    chain.forEach((edge, i) => {
      const straight = parts[i] ?? Infinity
      // Straight with nothing else to show it is a wall could be either.
      const crooked = built ? straight : straight <= 1 ? NEARLY : Infinity
      above[edge.x]?.push({ edge, crooked, long: chain.length >= LONG_EDGE })
    })
  }
  above.forEach((edges) => edges.sort((a, b) => a.edge.row - b.edge.row))
  return { above, faded }
}

/**
 * The columns the sun spoils. Clouds and white skies blow out too, but only the sun spreads a glow.
 * @param {Frame} frame
 * @param {number[]} rows  where sky stops
 * @returns {{ from: number, to: number }[] | 'glare'}
 */
function sunColumns({ data, width, height }, rows) {
  const least = new Uint8Array(width * height)
  for (let i = 0; i < least.length; i++) least[i] = Math.min(data[i * 4] ?? 0, data[i * 4 + 1] ?? 0, data[i * 4 + 2] ?? 0)
  /** @type {number[]} */
  const plain = []
  rows.forEach((row, x) => {
    for (let y = x % 3; y < row - 2; y += 3) if ((least[y * width + x] ?? 0) < BLOWN) plain.push(least[y * width + x] ?? 0)
  })
  // Low down in the spread, so that the glow itself doesn't set it.
  const sky = plain.toSorted((a, b) => a - b)[Math.floor(plain.length / 5)] ?? 255
  if (sky > WHITE_SKY) return []

  /** @type {{ from: number, to: number }[]} */
  const spoiled = []
  const seen = new Uint8Array(least.length)
  for (let start = 0; start < least.length; start++) {
    if (seen[start] || (least[start] ?? 0) < BLOWN) continue
    const patch = [start]
    seen[start] = 1
    let [sumX, sumY] = [0, 0]
    for (let k = 0; k < patch.length; k++) {
      const i = patch[k] ?? 0
      const x = i % width
      sumX += x
      sumY += (i - x) / width
      for (const j of [x ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (j < 0 || j >= least.length || seen[j] || (least[j] ?? 0) < BLOWN) continue
        seen[j] = 1
        patch.push(j)
      }
    }
    if (patch.length < SUN_SHARE * least.length) continue
    const [cx, cy] = [sumX / patch.length, sumY / patch.length]
    // Out from the middle every way: how bright it still is just past the patch, and how far it glows.
    let [ways, glowing] = [0, 0]
    /** @type {number[]} */
    const reaches = []
    for (let k = 0; k < 32; k++) {
      const [dx, dy] = [Math.cos((k * Math.PI) / 16), Math.sin((k * Math.PI) / 16)]
      const look = (/** @type {number} */ r) => {
        const [x, y] = [Math.round(cx + r * dx), Math.round(cy + r * dy)]
        return x < 0 || y < 0 || x >= width || y >= height ? null : least[y * width + x] ?? 0
      }
      let r = 0
      while ((look(r) ?? 0) >= BLOWN) r++
      const past = look(r + 2)
      if (past === null) continue
      ways++
      if (past < sky + 0.3 * (255 - sky)) continue
      glowing++
      while ((look(r) ?? 0) > sky + 0.08 * (255 - sky)) r++
      reaches.push(r)
    }
    if (glowing < 0.5 * ways) continue
    if (patch.length > GLARE_SHARE * least.length) return 'glare'
    const reach = median(reaches)
    spoiled.push({ from: cx - reach, to: cx + reach })
  }
  return spoiled
}

/**
 * Whether a clear blue sky stops at something of a warm color.
 * @param {Picture} picture
 * @param {number} x
 * @param {number} row
 */
function isWarmUnderBlue(picture, x, row) {
  // Clear of the edge itself, where the two are blended.
  const above = /** @type {const} */ ([x - WINDOW_SIDE, row - 2 * EDGE_ROWS, x + WINDOW_SIDE + 1, row - 2])
  const under = /** @type {const} */ ([x - WINDOW_SIDE, row + 2, x + WINDOW_SIDE + 1, row + 2 * EDGE_ROWS])
  const [red, , blue] = picture.stopSums
  if (!red || !blue || row <= 2) return false
  const [skyRed, skyBlue] = [mean(picture, red, ...above), mean(picture, blue, ...above)]
  const [itsRed, itsBlue] = [mean(picture, red, ...under), mean(picture, blue, ...under)]
  return skyBlue - skyRed > CLEAR_BLUE && itsRed - itsBlue > WARM && itsRed - skyRed < SUNSET
}

/**
 * Whether what is under the obvious line is surely not cloud.
 * @param {Picture} picture
 * @param {number} x
 * @param {number} row
 */
function isGroundBelow(picture, x, row) {
  const drop = dropAt(picture, x, row)
  if (drop < LEAST_DROP) return false
  if (isWarmUnderBlue(picture, x, row)) return true
  const rough = groundness(picture, x, row + 1, row + 1 + 2 * WINDOW_ROWS) >= 1
  const wide = dropAt(picture, x, row, 2 * WINDOW_ROWS)
  // Glare veils treetops: they fade into it over many rows, and smoothly.
  const crisp = dropAt(picture, x, row, 2) > 0.4 * wide
  return rough || (crisp && drop >= NOT_CLOUD_DROP)
}

/**
 * Whether a column with no line in it darkens on the way down, as fog does over trees.
 * @param {Picture} picture
 * @param {number} x
 */
function fadesOut(picture, x) {
  const { height, scoreSum } = picture
  const levels = Array.from({ length: Math.floor(height / WINDOW_ROWS) }, (_, i) =>
    mean(picture, scoreSum, x - WINDOW_SIDE, height - (i + 1) * WINDOW_ROWS, x + WINDOW_SIDE + 1, height - i * WINDOW_ROWS),
  )
  return Math.max(...levels) - (levels[0] ?? 0) > SKY_FADE
}

/**
 * The line to a part of a row, where one column has one clean edge near it.
 * @param {Picture} picture
 * @param {Totals} ground
 * @param {number} x
 * @param {number} row
 */
function sharpen(picture, ground, x, row) {
  const { width, height, score } = picture
  const near = WINDOW_ROWS / 2 + 2
  // Among twigs there is no one edge to find.
  if (mean(picture, ground, x - WINDOW_SIDE, row - 3 * near, x + WINDOW_SIDE + 1, row - near) > 0.1) return row
  // Light, not stops: half sky and half tree is halfway between them in light, but nearer sky in stops.
  const light = (/** @type {number} */ y) => 2 ** (score[Math.min(height - 1, Math.max(0, y)) * width + x] ?? 0)
  const level = (/** @type {number} */ from) => {
    let sum = 0
    for (let y = from; y < from + 3; y++) sum += light(y)
    return sum / 3
  }
  const [sky, under] = [level(row - near - 3), level(row + near)]
  if (Math.log2(sky / under) < LEAST_DROP) return row
  // Adding up how much of each row is sky puts the edge where it belongs without looking for it.
  let sum = row - near
  for (let y = row - near; y < row + near; y++) {
    sum += Math.min(1, Math.max(0, (light(y) - under) / (sky - under)))
  }
  return Math.min(height, Math.max(0, sum))
}

/**
 * How noisy the picture is, from its smoothest parts.
 * @param {Picture} picture
 * @returns {number} the standard deviation of the light in a pixel, which is much the same in light
 *   and in shade, where stops are not
 */
function lightNoise({ width, height, score }) {
  /** @type {number[]} */
  const tiles = []
  const light = score.map((value) => 2 ** value)
  for (let top = 0; top + NOISE_TILE <= height; top += NOISE_TILE) {
    for (let left = 0; left + NOISE_TILE <= width; left += NOISE_TILE) {
      let [sum, count] = [0, 0]
      for (let y = top; y < top + NOISE_TILE; y++) {
        for (let x = left + 1; x < left + NOISE_TILE - 1; x++, count++) {
          const i = y * width + x
          sum += ((light[i] ?? 0) - ((light[i - 1] ?? 0) + (light[i + 1] ?? 0)) / 2) ** 2
        }
      }
      // A pixel less the mean of two others varies by half as much again as a pixel does.
      tiles.push(sum / count / 1.5)
    }
  }
  return Math.sqrt(tiles.sort((a, b) => a - b)[Math.floor(tiles.length / 5)] ?? 0)
}

/**
 * The top of the bare tree in each column. Twigs are finer than the picture, so a crown never gets
 * solid: it is a net of darker pixels among brighter ones, far down the picture.
 * @param {Picture} picture
 * @returns {(number | null)[]} null for a column without one
 */
function crownTops(picture) {
  const { width, height, score } = picture
  const { drop, reach } = TWIG
  const count = width * height
  /** How much darker each is than the lesser of the highest before it and the highest after it, along one axis. */
  const dips = (/** @type {number} */ stride, /** @type {(i: number) => number} */ along, /** @type {number} */ length) =>
    score.map((value, i) => {
      const at = along(i)
      let [before, after] = [value, value]
      for (let d = 1; d <= reach; d++) {
        if (at - d >= 0) before = Math.max(before, score[i - d * stride] ?? 0)
        if (at + d < length) after = Math.max(after, score[i + d * stride] ?? 0)
      }
      return Math.min(before, after) - value
    })
  const across = dips(1, (i) => i % width, width)
  const down = dips(width, (i) => Math.floor(i / width), height)
  const noise = (TWIG_NOISE * lightNoise(picture)) / Math.LN2
  const twigs = new Uint8Array(count)
  for (let i = 0; i < count; i++) twigs[i] = Math.max(across[i] ?? 0, down[i] ?? 0) > Math.max(drop, noise / 2 ** (score[i] ?? 0)) ? 1 : 0
  const sums = totals(twigs, width, height)
  const dense = (/** @type {number} */ x, /** @type {number} */ side, /** @type {number} */ from, /** @type {number} */ to) =>
    mean(picture, sums, x - side, from, x + side + 1, to) >= CROWN.share
  return Array.from({ length: width }, (_, x) => {
    for (let y = 0, end = CROWN.rows; end <= height; y++, end++) {
      if (dense(x, CROWN_TOP.side, y, y + CROWN_TOP.rows) && dense(x, CROWN.side, y, end) && dense(x, CROWN.side, end - CROWN.rows / 2, end)) return y
    }
    return null
  })
}

/**
 * Find where sky stops in an upright camera frame. Made for one about 160 pixels on its long side.
 * @param {Frame} frame
 * @returns {Skyline} `rows` has the row where sky stops for each column, counted from the top and
 *   between pixels where it can be: 0 for no sky, `height` for nothing but sky, null when it can't
 *   tell. `sure` is the share of columns it could tell. `why` is set when the whole frame is no use.
 */
export function findSkyline(frame) {
  const { data, width, height } = frame
  const useless = (/** @type {'dark' | 'glare'} */ why) => ({ rows: new Array(width).fill(null), sure: 0, why })

  let bright = 0
  for (let i = 0; i < width * height; i++) {
    if (Math.max(data[i * 4] ?? 0, data[i * 4 + 1] ?? 0, data[i * 4 + 2] ?? 0) >= DARK_VALUE) bright++
  }
  if (bright < 0.05 * width * height) return useless('dark')

  const picture = measure(frame)
  let line = refine(picture, firstLine(picture))
  for (let pass = 0; pass < 2; pass++) line = refine(picture, line.rows)
  const passed = passClouds(picture, line)
  const sun = sunColumns(frame, line.rows)
  if (sun === 'glare') return useless('glare')

  const { above, faded } = weighEdges(picture, passed)

  const inSun = (/** @type {number} */ x) => sun.some(({ from, to }) => x >= from && x <= to)
  /** Columns with an edge that could be anything. */
  const doubtful = new Set()
  /** @type {(number | null)[]} */
  const rows = passed.map((row, x) => {
    if (inSun(x)) return null
    if (row === 0) return 0
    // Clear of the trees in the columns beside it.
    const clear = Math.min(...passed.slice(Math.max(0, x - 6), x + 7)) - 1
    const look = (/** @type {number} */ bottom) => groundness(picture, x, 0, bottom, 4)
    // Leaves reach the top of the picture. Twigs partway down leave clear sky over them.
    const top =
      clear >= WINDOW_ROWS
        ? Math.min(look(clear), look(Math.min(clear, 2 * WINDOW_ROWS)))
        : groundness(picture, x, 0, Math.max(1, row - 2), 0)
    if (top >= 1) return 0
    if (top >= MAYBE_GROUND) return null
    for (const { edge, crooked, long } of lastingEdges(picture, above[x] ?? [], row)) {
      if (crooked <= 1) return edge.row
      if (edge.sharp < SHARP_SHARE || (edge.blur > UNPLACED && crooked > NEARLY)) continue
      const from = Math.round(edge.row) + 1
      const to = Math.min(row, clear, from + 2 * WINDOW_ROWS)
      const under = to - from >= WINDOW_ROWS / 2 ? groundness(picture, x, from, to) : 0
      // White cloud against blue is the one sharp, uneven edge that is taken for sky.
      const [red, , blue] = edge.change
      if (under >= MAYBE_GROUND || blue < 0 || red < blue + 0.1 || long || crooked <= NEARLY) {
        doubtful.add(x)
        return null
      }
    }
    if (faded.has(x)) return null
    if (row >= height) return fadesOut(picture, x) ? null : height
    return isGroundBelow(picture, x, row) ? sharpen(picture, line.ground, x, row) : null
  })

  const between = (/** @type {number} */ x) => {
    const near = (/** @type {1 | -1} */ way) => Array.from({ length: DOUBT }, (_, i) => x + way * (i + 1)).some((i) => doubtful.has(i))
    return near(1) && near(-1)
  }
  const settled = rows.map((row, x) => {
    // A hill's edge is lost where it is steep, and is there on both sides of the gap.
    if (row !== null && row > 0 && between(x)) return null
    if (row === null || row === 0 || row === height) return row
    const near = [x - 2, x - 1, x + 1, x + 2].map((i) => rows[i]).filter((r) => typeof r === 'number')
    return near.some((other) => Math.abs(other - row) <= LONELY_ROWS) ? row : null
  })
  const crowns = crownTops(picture)
  const topped = settled.map((row, x) => {
    const crown = crowns[x] ?? null
    // Under the obvious line it is something in the yard, whether or not that line could be told.
    if (crown === null || inSun(x) || crown > (line.rows[x] ?? 0) + CROWN_NEAR) return row
    return row === null || row > crown + CROWN_NEAR ? crown : row
  })
  return { rows: topped, sure: topped.filter((row) => row !== null).length / width, why: null }
}
