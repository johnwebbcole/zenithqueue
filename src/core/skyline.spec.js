import { describe, expect, test } from 'vitest'
import { below, block, blotch, drawFrame, flat, leaves, mix, ragged, randomFrom } from './fixtures/madeUpFrames.js'
import { findSkyline } from './skyline.js'

/** @typedef {import('./fixtures/madeUpFrames.js').Color} Color */
/** @typedef {import('./fixtures/madeUpFrames.js').Paint} Paint */
/** @typedef {import('./fixtures/madeUpFrames.js').Scene} Scene */
/** @typedef {import('./fixtures/madeUpFrames.js').Thing} Thing */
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

// Bare trees came out as short pieces along single limbs, or as the hedge behind them (#204).
describe.each(SEEDS)('a bare tree (picture %i)', (seed) => {
  const [middle, top, foot] = [60, 45, 125]
  const random = randomFrom(seed)
  /** The crown's outline: a half circle on a trunk. */
  const crown = (/** @type {number} */ x) => (Math.abs(x - middle) < 40 ? foot - 35 - Math.sqrt(40 ** 2 - (x - middle) ** 2) * ((foot - 35 - top) / 40) : HEIGHT)
  const twigs = Array.from({ length: 70 }, () => ({ x: middle + (random() - 0.5) * 84, lean: (random() - 0.5) * 0.7, wide: 0.3 + 0.4 * random() }))
  const tree = {
    inside: (/** @type {number} */ x, /** @type {number} */ y) =>
      y > crown(x) && y < foot && twigs.some((twig) => Math.abs(x - twig.x - (foot - y) * twig.lean) < twig.wide),
    paint: flat([92, 80, 70]),
  }
  const hedge = () => 125
  /** Clear of the crown's steep sides. */
  const inner = (/** @type {(number | null)[]} */ rows) => rows.slice(middle - 28, middle + 29).map((row, i) => ({ row, x: middle - 28 + i }))

  test.each(/** @type {[string, Paint, Thing[]][]} */ ([
    ['over a hedge, on blue', blue, [below(hedge, dark)]],
    ['over nothing, on blue', blue, []],
    ['over a hedge, under an overcast', gray, [below(hedge, dark)]],
    ['over a pale roof, on blue', blue, [below(hedge, flat([196, 180, 168]))]],
  ]))('%s: the line is near the top of its crown, never under it', (_name, sky, under) => {
    const { rows, why } = findSkyline(drawFrame({ sky, things: [...under, tree], noise: 2, seed }))
    expect(why).toBeNull()
    const told = inner(rows).flatMap(({ row, x }) => (row === null ? [] : [row - crown(x)]))
    expect(told.length).toBeGreaterThan(45)
    told.sort((a, b) => a - b)
    expect(told[0]).toBeGreaterThan(-6)
    expect(told[told.length >> 1]).toBeLessThan(6)
    expect(told.at(-1)).toBeLessThan(30)
  })

  test('one twig, one bird and a wire over a hedge are not a tree', () => {
    const twig = { inside: (/** @type {number} */ x, /** @type {number} */ y) => y > 60 && Math.abs(x - 40 - (y - 60) * 0.2) < 0.6, paint: flat([60, 50, 45]) }
    const bird = { inside: (/** @type {number} */ x, /** @type {number} */ y) => Math.hypot(x - 80, (y - 50) * 2) < 3, paint: flat([30, 30, 34]) }
    const wire = { inside: (/** @type {number} */ x, /** @type {number} */ y) => Math.abs(y - 80 - 0.1 * x) < 0.5, paint: flat([25, 25, 28]) }
    expectLine({ sky: blue, things: [twig, bird, wire, below(hedge, dark)], noise: 2, seed }, hedge, { sure: 0.8 })
  })

  test('texture under a wall that can’t be told from cloud is not taken for treetops', () => {
    const wall = below(() => 60, flat([150, 175, 215]))
    const { rows } = findSkyline(drawFrame({ sky: blue, things: [wall, { ...tree, inside: (x, y) => y > 90 && tree.inside(x, y) }], noise: 2, seed }))
    for (const { row } of inner(rows)) if (row !== null) expect(row).toBeLessThan(63)
  })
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
