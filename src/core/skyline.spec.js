import { describe, expect, test } from 'vitest'
import { below, block, blotch, drawFrame, flat, leaves, mix, ragged, randomFrom } from './fixtures/madeUpFrames.js'
import { findSkyline } from './skyline.js'

/** @typedef {import('./fixtures/madeUpFrames.js').Color} Color */
/** @typedef {import('./fixtures/madeUpFrames.js').Paint} Paint */
/** @typedef {import('./fixtures/madeUpFrames.js').Scene} Scene */
/** @typedef {(x: number) => number} Line  the row that sky stops at */

const [WIDTH, HEIGHT] = [120, 160]

/** @type {Paint} */
const blue = (_x, y) => mix([70, 125, 205], [165, 200, 232], y / 140)
const gray = flat([205, 208, 212])
const dark = leaves([18, 32, 14], [52, 84, 38], 3)
const sunlit = leaves([70, 95, 35], [165, 190, 85], 4)
const brightest = leaves([110, 140, 50], [190, 215, 105], 5)

/** White cloud with gaps, or any two paints. */
const broken = (/** @type {number} */ seed, /** @type {Color} */ cloud = [240, 242, 246]) =>
  /** @type {Paint} */ (x, y) => {
    const thick = 0.6 * blotch(x, y * 1.7, 34, seed) + 0.28 * blotch(x, y * 1.7, 14, seed + 1) + 0.12 * blotch(x, y * 1.7, 6, seed + 2)
    return mix(blue(x, y), cloud, (thick - 0.5) / 0.07)
  }

const SEEDS = [1, 2, 3]
const treeline = (/** @type {number} */ seed) => ragged(100 + seed * 4, 16, seed * 10)

/**
 * How far each column that was told is from the line drawn, in rows. A column is a pixel wide, so
 * any height the line has within it is right.
 */
function errors(/** @type {(number | null)[]} */ rows, /** @type {Line} */ line) {
  return rows.flatMap((row, x) => {
    if (row === null) return []
    const drawn = [x, x + 0.25, x + 0.5, x + 0.75, x + 1].map((at) => Math.min(HEIGHT, Math.max(0, line(at))))
    return [Math.max(0, Math.min(...drawn) - row, row - Math.max(...drawn))]
  })
}

/** Checks the columns told against the line, and that enough were told. */
function expectLine(/** @type {Scene} */ scene, /** @type {Line} */ line, /** @type {{ sure: number, within?: number }} */ { sure, within = 2 }) {
  const found = findSkyline(drawFrame(scene))
  expect(found.why).toBeNull()
  expect(found.sure).toBeCloseTo(found.rows.filter((row) => row !== null).length / WIDTH, 9)
  expect(found.sure).toBeGreaterThanOrEqual(sure)
  expect(Math.max(0, ...errors(found.rows, line))).toBeLessThanOrEqual(within)
  return found.rows
}

describe.each(SEEDS)('trees against the sky (picture %i)', (seed) => {
  const line = treeline(seed)
  const things = [below(line, dark)]
  const lit = [below(line, sunlit)]

  test.each(/** @type {[string, Scene][]} */ ([
    ['blue sky', { sky: blue, things, noise: 4 }],
    ['overcast', { sky: gray, things, noise: 6 }],
    ['an overcast blown out to white', { sky: gray, things, noise: 4, exposure: 1.6 }],
    ['no grain at all', { sky: gray, things }],
    ['a warm evening sky', { sky: (_x, y) => mix([150, 150, 175], [250, 190, 120], y / 120), things, noise: 4 }],
    ['a blue-gray overcast', { sky: (_x, y) => mix([130, 142, 160], [170, 180, 194], y / 120), things, noise: 4, balance: [0.92, 0.98, 1.08] }],
    ['a sky much paler toward the horizon', { sky: (_x, y) => mix([45, 100, 190], [225, 235, 242], (y / 120) ** 1.5), things, noise: 4 }],
    ['sunlit leaves', { sky: blue, things: lit, noise: 4 }],
    ['the brightest leaves on a deep blue sky', { sky: (_x, y) => mix([35, 85, 165], [95, 150, 215], y / 150), things: [below(line, brightest)], noise: 4 }],
    ['dark corners, as dark as the leaves', { sky: gray, things: lit, noise: 4, falloff: 0.55 }],
    ['a strip of sky', { sky: blue, things: [below((x) => line(x) - 80, dark)], noise: 4 }],
  ]))('%s', (_name, scene) => {
    const drawn = _name === 'a strip of sky' ? (/** @type {number} */ x) => line(x) - 80 : line
    expectLine({ ...scene, seed }, drawn, { sure: 0.95 })
  })

  test('exposure does not matter: a third of the light', () => {
    expectLine({ sky: gray, things, noise: 3, exposure: 1 / 3, seed }, line, { sure: 0.95, within: 3 })
  })

  test('an uneven overcast', () => {
    const shade = (/** @type {number} */ x, /** @type {number} */ y) => 1 + 0.36 * (blotch(x, y * 1.6, 40, seed) - 0.5)
    expectLine({ sky: (x, y) => [185 * shade(x, y), 190 * shade(x, y), 198 * shade(x, y)], things, noise: 4, seed }, line, { sure: 0.8 })
  })

  test('a slope of 10°', () => {
    const slope = (/** @type {number} */ x) => 100 + (x - WIDTH / 2) * Math.tan(Math.PI / 18) + 0.4 * (line(x) - 100 - seed * 4)
    expectLine({ sky: blue, things: [below(slope, dark)], noise: 4, seed }, slope, { sure: 0.95 })
  })

  test('wires are stepped over', () => {
    const wires = { inside: (/** @type {number} */ x, /** @type {number} */ y) => Math.abs(y - 40 - 0.1 * x) < 0.5 || Math.abs(y - 52 - 0.07 * x) < 0.5, paint: flat([25, 25, 28]) }
    expectLine({ sky: blue, things: [wires, ...things], noise: 4, seed }, line, { sure: 0.8 })
  })

  test.each(/** @type {[string, Color][]} */ ([
    ['white', [245, 246, 248]],
    ['gray', [186, 190, 198]],
  ]))('broken %s cloud with blue gaps: right, or can’t tell', (_name, cloud) => {
    expectLine({ sky: broken(seed * 10, cloud), things, noise: 4, seed }, line, { sure: 0.3 })
  })

  test('the sun: columns through its glow can’t be told, and the rest are right', () => {
    const sun = { x: 50 + 8 * seed, y: 72 + 4 * seed, radius: 12, reach: 30 }
    const rows = expectLine({ sky: blue, things, noise: 4, sun, seed }, line, { sure: 0.1 })
    for (let x = Math.ceil(sun.x - 27); x <= sun.x + 27; x++) expect(rows[x], `column ${x}`).toBeNull()
  })
})

describe('an edge partway down a row is found there, with no lean up or down', () => {
  test.each(/** @type {[string, Paint, Partial<Scene>, number][]} */ ([
    ['plain trees', flat([35, 58, 26]), {}, 0.1],
    ['leaves', dark, {}, 0.1],
    ['sunlit leaves', sunlit, {}, 0.1],
    ['leaves, with noise', dark, { noise: 4 }, 0.1],
    // Noise is a bigger share of what light there is.
    ['leaves in a third of the light', dark, { noise: 3, exposure: 1 / 3 }, 0.15],
  ]))('%s', (_name, paint, scene, within) => {
    for (const sky of [blue, gray]) {
      for (const drawn of [80, 80.25, 80.5, 80.75]) {
        const { rows, sure } = findSkyline(drawFrame({ ...scene, sky, things: [below(() => drawn, paint)], looks: 4 }))
        expect(sure).toBe(1)
        const lean = rows.reduce((/** @type {number} */ sum, row) => sum + (row ?? 0) - drawn, 0) / WIDTH
        expect(Math.abs(lean), `row ${drawn}: ${lean}`).toBeLessThanOrEqual(within)
      }
    }
  })
})

test('the sun over half the picture spoils it', () => {
  const sun = { x: 60, y: 70, radius: 64, reach: 30 }
  expect(findSkyline(drawFrame({ sky: blue, things: [below(treeline(1), dark)], noise: 4, sun }))).toEqual({
    rows: new Array(WIDTH).fill(null),
    sure: 0,
    why: 'glare',
  })
})

test.each(SEEDS)('bare branches: the line is where they cover half the window, not at the topmost twig (picture %i)', (seed) => {
  const random = randomFrom(seed)
  const [tip, trunk] = [50, 120]
  const twigs = Array.from({ length: 90 }, () => ({ x: random() * WIDTH, lean: (random() - 0.5) * 0.4, top: tip + (trunk - tip) * Math.sqrt(random()) }))
  const inside = (/** @type {number} */ x, /** @type {number} */ y) =>
    y >= trunk || twigs.some((twig) => y > twig.top && Math.abs(x - twig.x - (trunk - y) * twig.lean) < 0.6)
  const { rows, why } = findSkyline(drawFrame({ sky: gray, things: [{ inside, paint: flat([42, 37, 31]) }], noise: 3, seed }))
  expect(why).toBeNull()
  /** The share of pixels more than half covered in a window of 8 rows and 5 columns, as drawn. */
  const cover = (/** @type {number} */ x, /** @type {number} */ y) => {
    let [covered, all] = [0, 0]
    for (let row = y - 4; row < y + 4; row++) {
      for (let column = Math.max(0, x - 2); column <= Math.min(WIDTH - 1, x + 2); column++) {
        const looks = [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]
        all++
        if (looks.filter(([dx = 0, dy = 0]) => inside(column + dx, row + dy)).length > 2) covered++
      }
    }
    return covered / all
  }
  const told = rows.flatMap((row, x) => (row === null ? [] : [{ row, x }]))
  expect(told.length).toBeGreaterThan(WIDTH / 4)
  const topmost = Math.min(...twigs.map((twig) => twig.top))
  for (const { row, x } of told) {
    expect(row).toBeGreaterThan(topmost + 4)
    // A few pixels either way, for the blending at a twig's edge.
    const near = Array.from({ length: 9 }, (_, i) => cover(x, Math.round(row) - 4 + i))
    expect(Math.min(...near), `column ${x}`).toBeLessThanOrEqual(0.65)
    expect(Math.max(...near), `column ${x}`).toBeGreaterThanOrEqual(0.4)
  }
})

describe.each(SEEDS)('buildings (picture %i)', (seed) => {
  const line = treeline(seed)
  const [left, right, top] = [30 + 4 * seed, 80 + 4 * seed, 55 + 5 * seed]
  const over = (/** @type {number} */ x) => x >= left && x < right
  const gable = (/** @type {number} */ x) => top + Math.abs(x - (left + right) / 2) * 0.5
  /** Right within a column either side, since a wall's edge can fall inside one. */
  const near = (/** @type {Line} */ drawn) => /** @type {(rows: (number | null)[]) => void} */ (rows) => {
    rows.forEach((row, x) => {
      if (row === null) return
      const off = [-1, 0, 1].map((d) => errors([row], (at) => drawn(at + x + d))[0] ?? 0)
      expect(Math.min(...off), `column ${x}: ${row}`).toBeLessThanOrEqual(2)
    })
  }

  test.each(/** @type {[string, Paint, Color][]} */ ([
    ['a pale wall, 12% darker than the overcast', gray, [180, 183, 187]],
    ['a pale wall, 6% darker', gray, [193, 196, 199]],
    ['a white wall on blue', blue, [232, 230, 222]],
    ['a blue wall on blue', blue, [92, 135, 192]],
    ['a brick wall', gray, [150, 88, 70]],
  ]))('%s', (_name, sky, wall) => {
    const things = [below(line, dark), block({ left, right, top }, flat(wall))]
    const { rows } = findSkyline(drawFrame({ sky, things, noise: 4, seed }))
    near((x) => (over(x) ? Math.min(top, line(x)) : line(x)))(rows)
    const told = rows.slice(left + 2, right - 2).filter((row) => row !== null)
    expect(told.length).toBeGreaterThan(0.8 * (right - left - 4))
  })

  test.each(/** @type {[string, Paint, Color][]} */ ([
    ['under snow, on blue', blue, [240, 243, 250]],
    ['under snow, on overcast', gray, [238, 240, 244]],
    ['of gray slate', gray, [125, 126, 130]],
  ]))('a pitched roof %s', (_name, sky, roof) => {
    const things = [
      below(line, dark),
      block({ left, right, top: top + 34 }, flat([120, 84, 70])),
      { inside: (/** @type {number} */ x, /** @type {number} */ y) => over(x) && y >= gable(x) && y < top + 34, paint: flat(roof) },
    ]
    const { rows, sure } = findSkyline(drawFrame({ sky, things, noise: 4, seed }))
    near((x) => (over(x) ? Math.min(gable(x), line(x)) : line(x)))(rows)
    expect(sure).toBeGreaterThan(0.8)
  })

  test('a wall right across the picture', () => {
    const wall = below(() => top, flat([180, 183, 187]))
    expectLine({ sky: gray, things: [wall], noise: 4, seed }, () => top, { sure: 0.95 })
  })
})

// The first real recording had a sunlit roof under a cloudless sky, and it was taken for cloud (#202).
describe.each(SEEDS)('a warm color under a clear blue sky (picture %i)', (seed) => {
  const eaves = (/** @type {number} */ x) => 70 + 4 * seed + 0.08 * x
  test.each(/** @type {[string, Color][]} */ ([
    ['a sunlit pale roof', [128, 119, 102]],
    ['a brown roof', [112, 99, 82]],
    ['a tan wall in shade', [104, 94, 78]],
  ]))('%s is found', (_name, color) => {
    expectLine({ sky: blue, things: [below(eaves, flat(color))], noise: 2, seed }, eaves, { sure: 0.95, within: 1 })
  })

  test('a wall as red and bright as a sunset cloud is found or left out, never put lower', () => {
    expectLine({ sky: blue, things: [below(eaves, flat([215, 172, 140]))], noise: 2, seed }, eaves, { sure: 0 })
  })

  // Soft at its edge, as cloud is.
  const bank = (/** @type {Color} */ color, bottom = Infinity) => /** @type {Paint} */ ((x, y) => {
    const top = ragged(70, 14, seed)(x)
    return mix(blue(x, y), color, Math.min((y - top) / 8, (bottom - y) / 8))
  })
  /** @type {[string, Color][]} */
  const clouds = [
    ['white', [240, 242, 246]],
    ['gray', [150, 155, 163]],
    ['dark', [112, 116, 124]],
    ['sunset', [250, 176, 128]],
    ['dull pink', [205, 160, 150]],
  ]
  test.each(clouds)('%s cloud down to the bottom of the picture is not', (_name, color) => {
    const { rows } = findSkyline(drawFrame({ sky: bank(color), noise: 2, seed }))
    expect(rows.filter((row) => row !== null && row < HEIGHT)).toEqual([])
  })
  test.each(clouds)('%s cloud over trees leaves the line at the trees', (_name, color) => {
    const line = (/** @type {number} */ x) => treeline(seed)(x) + 20
    expectLine({ sky: bank(color), things: [below(line, dark)], noise: 2, seed }, line, { sure: 0 })
  })
})

describe('nothing to find', () => {
  test.each(/** @type {[string, Paint][]} */ ([
    ['dark leaves', dark],
    ['sunlit leaves', sunlit],
    ['the brightest leaves', brightest],
  ]))('no sky: %s', (_name, sky) => {
    expect(findSkyline(drawFrame({ sky, noise: 4 }))).toEqual({ rows: new Array(WIDTH).fill(0), sure: 1, why: null })
  })

  test.each(/** @type {[string, Paint][]} */ ([
    ['blue', blue],
    ['one flat blue', flat([110, 160, 220])],
    ['gray', gray],
    ['white', flat([255, 255, 255])],
  ]))('all sky: %s', (_name, sky) => {
    expect(findSkyline(drawFrame({ sky, noise: 4 }))).toEqual({ rows: new Array(WIDTH).fill(HEIGHT), sure: 1, why: null })
  })

  test('night, or a covered lens', () => {
    const night = drawFrame({ sky: flat([12, 12, 14]), things: [below(treeline(1), flat([4, 5, 4]))], noise: 5 })
    expect(findSkyline(night)).toEqual({ rows: new Array(WIDTH).fill(null), sure: 0, why: 'dark' })
  })
})

test('a frame on its side works too', () => {
  const line = treeline(1)
  const things = [below((x) => line(x) - 40, dark)]
  const { rows, sure } = findSkyline(drawFrame({ width: 160, height: 120, sky: blue, things, noise: 4 }))
  expect(rows).toHaveLength(160)
  expect(sure).toBeGreaterThan(0.95)
  expect(Math.max(...errors(rows, (x) => line(x) - 40))).toBeLessThanOrEqual(2)
})
