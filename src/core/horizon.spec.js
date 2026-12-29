import { describe, expect, test } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import {
  addPoint,
  chooseHorizonFiles,
  compassName,
  forEditing,
  horizonFromMask,
  hznFileName,
  parseHorizon,
  movePoint,
  openHorizon,
  parseHzn,
  raiseTrees,
  removePoint,
  simplify,
  toHzn,
  treeAltitude,
} from './horizon.js'
import { clearWindows, trackTarget } from './sky.js'

/**
 * Paint a mask: transparent sky, green below altAt(az).
 * @param {number} width
 * @param {number} height
 * @param {(az: number) => number} altAt
 */
function paintMask(width, height, altAt) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let x = 0; x < width; x++) {
    const top = Math.round(((90 - altAt((x / width) * 360)) / 180) * height)
    for (let y = top; y < height; y++) data.set([0, 255, 0, 255], (y * width + x) * 4)
  }
  return { data, width, height }
}

describe('parseHzn', () => {
  test('reads direction and altitude pairs, sorted by direction', () => {
    expect(parseHzn('90,12.5\r\n0,27.67\n\n')).toEqual([
      { az: 0, alt: 27.67 },
      { az: 90, alt: 12.5 },
    ])
  })
  test('names the bad line when the file is not a horizon', () => {
    expect(() => parseHzn('0,10\nhello')).toThrow(/line 2/i)
  })
  test('rejects a file with no points', () => {
    expect(() => parseHzn('\n')).toThrow(/no horizon points/i)
  })
})

// Every sample here is made up, in the layout each program documents or reads. None is anyone's yard.
describe('parseHorizon', () => {
  const made = [
    { az: 0, alt: 12 },
    { az: 90, alt: 25.5 },
    { az: 200, alt: 8 },
  ]

  test('reads a Stellarium horizon with its landscape.ini', () => {
    const text = '# Azimuth Altitude\n\n0 12\n90 25.5\n200 8\n'
    const settings = '[landscape]\nname = Made up\ntype = polygonal\npolygonal_horizon_list = horizon.txt\n'
    expect(parseHorizon(text, { fileName: 'horizon.txt', settings })).toEqual({ format: 'Stellarium', points: made })
  })
  test('reads a N.I.N.A. .hrz file', () => {
    const text = '# Az Alt\r\n0 12\r\n90 25.5\r\n200 8\r\n'
    expect(parseHorizon(text, { fileName: 'Made up.HRZ' })).toEqual({ format: 'N.I.N.A.', points: made })
  })
  test('reads the pairs typed into Telescopius, which nothing tells apart from the others', () => {
    expect(parseHorizon('0 12\n90 25.5\n200 8', { fileName: 'telescopius.txt' })).toEqual({ format: 'pairs', points: made })
  })
  test('reads an Observer Pro .hzn file as parseHzn does, even one that could be either way round', () => {
    const text = '0,12\r\n90,25.5\r\n'
    expect(parseHorizon(text, { fileName: 'yard.hzn' })).toEqual({ format: 'Observer Pro', points: parseHzn(text) })
    expect(() => parseHorizon('0 12\n200 8', { fileName: 'yard.hzn' })).toThrow(/line 1/i)
  })
  test('accepts comments, blank lines, a byte order mark, mixed separators and Windows line endings', () => {
    const text = '\uFEFF# made up\r\n\r\n  ; another comment\r\n0\t12\r\n90 , 25.5\r\n  200;8  \r\n\r\n'
    expect(parseHorizon(text).points).toEqual(made)
  })
  test('turns directions over 360 or below 0 into the same compass direction', () => {
    expect(parseHorizon('-160 8\n450 25.5\n720 12').points).toEqual(made)
  })
  test('keeps a different altitude at 360 just before north, as N.I.N.A. does', () => {
    const { points } = parseHorizon('0 10\n180 20\n360 40')
    expect(treeAltitude(points, 0)).toBe(10)
    expect(treeAltitude(points, 359.99)).toBeCloseTo(40, 1)
  })
  test('rejects a file that could be direction first or altitude first', () => {
    expect(() => parseHorizon('10 0\n20 45\n30 90')).toThrow(/either/i)
    expect(() => parseHorizon('0,12\n90,25', { fileName: 'yard.txt' })).toThrow(/either/i)
  })
  test('names the line of a file that has the altitude first', () => {
    expect(() => parseHorizon('# x\n12 0\n8 200')).toThrow(/line 3.*direction first/i)
  })
  test.each([
    ['notes, not a horizon', 'Shopping list\n- milk', /line 1/i],
    ['a header row', 'az,alt\n0,10', /line 1/i],
    ['a third column', '0 10\n200 10 3', /line 2/i],
    ['an empty field', '0,,10', /line 1/i],
    ['only comments', '# nothing\n\n', /no horizon points/i],
  ])('rejects %s', (_, text, error) => {
    expect(() => parseHorizon(text)).toThrow(error)
  })

  const listed = '[landscape]\npolygonal_horizon_list = h.txt\n'
  test.each([
    ['azDeg_altDeg', '0 30\n180 60', 30, 60],
    ['azDeg_zdDeg', '0 60\n180 30', 30, 60],
    ['azRad_altRad', `0 ${Math.PI / 6}\n${Math.PI} ${Math.PI / 3}`, 30, 60],
    ['azRad_zdRad', `0 ${Math.PI / 3}\n${Math.PI} ${Math.PI / 6}`, 30, 60],
    ['azGrad_altGrad', '0 20\n200 50', 18, 45],
    ['azGrad_zdGrad', '0 80\n200 50', 18, 45],
  ])('reads a Stellarium list in %s', (mode, text, north, south) => {
    const { points } = parseHorizon(text, { settings: `${listed}polygonal_horizon_list_mode = ${mode}\n` })
    expect(points.map((p) => p.az)).toEqual([0, expect.closeTo(180)])
    expect(points[0]?.alt).toBeCloseTo(north)
    expect(points[1]?.alt).toBeCloseTo(south)
  })
  test('turns a Stellarium list by polygonal_angle_rotatez, and no other angle', () => {
    const settings = `; comment\n${listed}angle_rotatez = 45\npolygonal_angle_rotatez=-90\n[location]\npolygonal_angle_rotatez=10\n`
    expect(parseHorizon('0 30\n180 60', { settings }).points).toEqual([
      { az: 90, alt: 60 },
      { az: 270, alt: 30 },
    ])
  })
  test('a landscape.ini settles the order, and lets further columns be ignored as Stellarium does', () => {
    expect(parseHorizon('10 20 rock\n80 40 roof', { settings: listed }).points).toEqual([
      { az: 10, alt: 20 },
      { az: 80, alt: 40 },
    ])
  })
  test.each([
    ['a panorama with no horizon line', '[landscape]\ntype = spherical\n', /no horizon line/i],
    ['an unknown mode', `${listed}polygonal_horizon_list_mode = altDeg_azDeg\n`, /altDeg_azDeg/],
    ['a turn that is not a number', `${listed}polygonal_angle_rotatez = north\n`, /rotatez/],
  ])('rejects a landscape.ini for %s', (_, settings, error) => {
    expect(() => parseHorizon('0 10\n200 10', { settings })).toThrow(error)
  })
})

describe('chooseHorizonFiles', () => {
  const file = (/** @type {string} */ name) => ({ name })

  test('takes one horizon file', () => {
    const horizon = file('yard.hrz')
    expect(chooseHorizonFiles([horizon])).toEqual({ horizon, settings: undefined })
  })
  test('takes a horizon file with its landscape.ini, in either order', () => {
    const [horizon, settings] = [file('horizon.txt'), file('Landscape.INI')]
    expect(chooseHorizonFiles([horizon, settings])).toEqual({ horizon, settings })
    expect(chooseHorizonFiles([settings, horizon])).toEqual({ horizon, settings })
  })
  test.each([
    [['landscape.zip'], /zip/i],
    [['landscape.ini'], /together with/i],
    [['a.hrz', 'b.hrz'], /one horizon file/i],
    [['mask.png', 'landscape.ini'], /one horizon file/i],
    [['a.ini', 'b.ini'], /one horizon file/i],
    [['a.txt', 'b.ini', 'c.png'], /one horizon file/i],
  ])('refuses %j', (names, error) => {
    expect(() => chooseHorizonFiles(names.map(file))).toThrow(error)
  })
})

describe('treeAltitude', () => {
  const points = [
    { az: 10, alt: 10 },
    { az: 350, alt: 30 },
  ]
  test('interpolates across north', () => {
    expect(treeAltitude(points, 0)).toBeCloseTo(20)
    expect(treeAltitude(points, 355)).toBeCloseTo(25)
  })
  test('interpolates between neighbours and accepts any angle', () => {
    expect(treeAltitude(points, 180)).toBeCloseTo(20)
    expect(treeAltitude(points, 370)).toBeCloseTo(10)
  })
  test('takes the nearest point on each side of a long line, in any order of asking', () => {
    const line = Array.from({ length: 90 }, (_, i) => ({ az: i * 4, alt: i % 2 ? 20 : 10 }))
    expect(treeAltitude(line, 0)).toBe(10)
    expect(treeAltitude(line, 201)).toBeCloseTo(12.5)
    expect(treeAltitude(line, 4)).toBe(20)
    expect(treeAltitude(line, 358)).toBeCloseTo(15)
  })
  test('a single point is the height all round, and a repeated direction takes the later one', () => {
    expect(treeAltitude([{ az: 90, alt: 12 }], 300)).toBe(12)
    const step = [
      { az: 0, alt: 0 },
      { az: 90, alt: 10 },
      { az: 90, alt: 30 },
      { az: 180, alt: 30 },
    ]
    expect(treeAltitude(step, 90)).toBe(30)
    expect(treeAltitude(step, 45)).toBeCloseTo(5)
  })
  test('looks at only a few points of a long line, since every step of every target asks', () => {
    let reads = 0
    const line = new Proxy(
      Array.from({ length: 360 }, (_, az) => ({ az, alt: 15 })),
      {
        get(target, key, receiver) {
          if (typeof key === 'string' && /^\d+$/.test(key)) reads++
          return Reflect.get(target, key, receiver)
        },
      },
    )
    treeAltitude(line, 200.5)
    expect(reads).toBeLessThan(15)
  })
  test('an empty mask is an open horizon', () => {
    expect(treeAltitude([], 123)).toBe(0)
  })
})

describe('horizonFromMask', () => {
  test.each([
    [2048, 1024],
    [6174, 3072],
  ])('reads altitudes at %i x %i', (w, h) => {
    const points = horizonFromMask(paintMask(w, h, (az) => (az < 180 ? 20 : 45)))
    expect(points).toHaveLength(360)
    expect(treeAltitude(points, 90)).toBeCloseTo(20, 0)
    expect(treeAltitude(points, 270)).toBeCloseTo(45, 0)
  })
  test('ignores the false drop in the last degree', () => {
    const points = horizonFromMask(paintMask(2048, 1024, (az) => (az > 359.1 ? 0 : 30)))
    expect(treeAltitude(points, 359.5)).toBeCloseTo(30, 0)
  })
  test('a fully transparent image is an open horizon', () => {
    const points = horizonFromMask({ data: new Uint8ClampedArray(360 * 180 * 4), width: 360, height: 180 })
    expect(points.every((p) => p.alt === 0)).toBe(true)
  })
})

const hzn = new URL('../../Back Yard 4.hzn', import.meta.url)
const png = new URL('../../Back Yard 4.png', import.meta.url)
describe.skipIf(!existsSync(hzn) || !existsSync(png))('real Observer Pro export', () => {
  test('PNG and .hzn agree within 2 degrees in every direction', () => {
    const exact = parseHzn(readFileSync(hzn, 'utf8'))
    const read = horizonFromMask(PNG.sync.read(readFileSync(png)))
    const worst = Math.max(...exact.map((p) => Math.abs(p.alt - treeAltitude(read, p.az))))
    expect(worst).toBeLessThan(2)
  })
})

describe('raiseTrees', () => {
  /** A tree line with a point at every whole degree, as a PNG mask gives. */
  const dense = Array.from({ length: 360 }, (_, az) => ({ az, alt: 15 }))
  /** @param {import('./horizon.js').HorizonPoint[]} points */
  const sorted = (points) => points.every((p, i) => p.az >= (points[i - 1]?.az ?? 0) && p.az < 360)

  test('raises the trees to the height in the direction given', () => {
    const raised = raiseTrees(dense, 200.4, 41.3)
    expect(treeAltitude(raised, 200.4)).toBe(41.3)
    expect(sorted(raised)).toBe(true)
  })
  test('falls back to the old line over 3° on each side, and leaves 4° away unchanged', () => {
    const raised = raiseTrees(dense, 200, 45)
    for (const side of [-1, 1]) {
      expect(treeAltitude(raised, 200 + side * 1)).toBeCloseTo(35)
      expect(treeAltitude(raised, 200 + side * 2)).toBeCloseTo(25)
      expect(treeAltitude(raised, 200 + side * 3)).toBeCloseTo(15)
      expect(treeAltitude(raised, 200 + side * 4)).toBe(15)
    }
  })
  test('does the same between the points of a sparse line', () => {
    const line = [
      { az: 0, alt: 10 },
      { az: 180, alt: 28 },
    ]
    const raised = raiseTrees(line, 90, 40)
    expect(treeAltitude(raised, 90)).toBe(40)
    for (const az of [4, 86, 94, 179, 270]) expect(treeAltitude(raised, az)).toBeCloseTo(treeAltitude(line, az))
    expect(treeAltitude(raised, 87)).toBeCloseTo(18.7)
  })
  test.each([359, 0, 1])('works at %i°, either side of north', (az) => {
    const raised = raiseTrees(dense, az, 45)
    expect(treeAltitude(raised, az)).toBe(45)
    expect(treeAltitude(raised, az + 1.5)).toBeCloseTo(30)
    expect(treeAltitude(raised, az - 1.5)).toBeCloseTo(30)
    expect(treeAltitude(raised, az + 4)).toBe(15)
    expect(treeAltitude(raised, az - 4)).toBe(15)
    expect(sorted(raised)).toBe(true)
  })
  test('never lowers a point, or the line between points', () => {
    const line = [
      { az: 88, alt: 60 },
      { az: 89, alt: 5 },
      { az: 91, alt: 5 },
      { az: 92, alt: 50 },
    ]
    const raised = raiseTrees(line, 90, 30)
    for (let az = 0; az < 360; az += 0.25) {
      expect(treeAltitude(raised, az)).toBeGreaterThanOrEqual(treeAltitude(line, az) - 1e-9)
    }
    expect(treeAltitude(raised, 88)).toBe(60)
    expect(treeAltitude(raised, 90)).toBe(30)
  })
  test('gives back the same mask when the trees there are already as high', () => {
    expect(raiseTrees(dense, 200, 15)).toBe(dense)
    expect(raiseTrees(dense, 200, 10)).toBe(dense)
  })
  test('starts a tree line from an empty one', () => {
    const raised = raiseTrees([], 100, 40)
    expect(treeAltitude(raised, 100)).toBe(40)
    expect(treeAltitude(raised, 104)).toBe(0)
    expect(treeAltitude(raised, 280)).toBe(0)
  })
  test.each([100, 101, 280])('keeps the rest of a one-point mask, with its point at %i°', (at) => {
    const raised = raiseTrees([{ az: at, alt: 20 }], 100, 40)
    expect(treeAltitude(raised, 100)).toBe(40)
    expect(treeAltitude(raised, 96)).toBe(20)
    expect(treeAltitude(raised, 200)).toBe(20)
    expect(sorted(raised)).toBe(true)
  })
  test('a repeated tap changes nothing more', () => {
    const once = raiseTrees(dense, 123.456, 41.7)
    expect(raiseTrees(once, 123.456, 41.7)).toBe(once)
  })
  test('leaves the mask it was given alone, so undo gives it back exactly', () => {
    const before = structuredClone(dense)
    raiseTrees(dense, 1, 60)
    expect(dense).toEqual(before)
  })
  test('the next plan ends the target 2° above the corrected trees (D-13)', () => {
    const site = { name: 'Downtown Chicago', lat: 41.8781, lon: -87.6298, elevM: 181, tz: 'America/Chicago' }
    const [start, end] = [new Date('2027-01-10T01:00:00Z'), new Date('2027-01-10T11:00:00Z')]
    const track = trackTarget({ ra: 38.2, dec: 61.45 }, site, start, end)
    const limits = { minAltDeg: 30, marginDeg: 2 }
    // Heading down the northwest, it meets branches well above the mask's trees.
    const met = track.find((step, i) => step.az > 270 && step.alt < (track[i - 1]?.alt ?? 0) && step.alt < 50)
    if (!met) throw new Error('the made-up target never sinks to 50°')
    const before = clearWindows(track, dense, limits)
    const after = clearWindows(track, raiseTrees(dense, met.az, met.alt), limits)
    expect(before.some((w) => w.start <= met.time && met.time <= w.end)).toBe(true)
    expect(after.some((w) => w.start <= met.time && met.time <= w.end)).toBe(false)
    expect(after[0]?.endsBecause).toBe('trees')
  })
})

describe('compassName', () => {
  test.each([
    [0, 'north'],
    [22, 'north'],
    [23, 'northeast'],
    [225, 'southwest'],
    [338, 'north'],
    [-45, 'northwest'],
  ])('%i° is %s', (az, name) => {
    expect(compassName(az)).toBe(name)
  })
})

// Made-up trees only.
/** The largest gap between two lines, looking every tenth of a degree. */
function apart(
  /** @type {import('./horizon.js').HorizonPoint[]} */ a,
  /** @type {import('./horizon.js').HorizonPoint[]} */ b,
) {
  return Math.max(...Array.from({ length: 3600 }, (_, i) => Math.abs(treeAltitude(a, i / 10) - treeAltitude(b, i / 10))))
}

test('a line with a single direction runs a whole turn from one height to the other', () => {
  const step = [{ az: 90, alt: 30 }, { az: 90, alt: 10 }]
  expect(treeAltitude(step, 90)).toBe(10)
  expect(treeAltitude(step, 270)).toBe(20)
})

describe('simplify', () => {
  const wavy = Array.from({ length: 360 }, (_, az) => ({
    az,
    alt: 24 + 12 * Math.sin(((az + 200) * Math.PI) / 180) + 3 * Math.sin((az * 7 * Math.PI) / 180),
  }))

  test('keeps far fewer points, all within the tolerance of the original, including across north', () => {
    const kept = simplify(wavy, 0.5)
    expect(kept.length).toBeLessThan(90)
    expect(apart(kept, wavy)).toBeLessThanOrEqual(0.5 + 1e-9)
    expect(kept.map((p) => p.az)).toEqual(kept.map((p) => p.az).toSorted((a, b) => a - b))
    for (const point of kept) expect(wavy).toContain(point)
  })
  test('drops points on a straight line that runs across north', () => {
    const points = [
      { az: 10, alt: 20 },
      { az: 180, alt: 5 },
      { az: 350, alt: 16 },
      { az: 0, alt: 18 },
    ].sort((a, b) => a.az - b.az)
    expect(simplify(points, 0.5).map((p) => p.az)).toEqual([10, 180, 350])
  })
  test('makes a flat mask a single point', () => {
    const flat = Array.from({ length: 360 }, (_, az) => ({ az, alt: 12 }))
    expect(simplify(flat, 0.5)).toHaveLength(1)
    expect(apart(simplify(flat, 0.5), flat)).toBe(0)
  })
  test('keeps a step where two points share a direction, at north and elsewhere', () => {
    const { points } = parseHorizon('0 10\n90 10\n90 30\n180 20\n360 40')
    const kept = simplify(points, 0.5)
    expect(kept).toEqual(points)
    expect(apart(kept, points)).toBe(0)
  })
  test('copes with no points, one point and every point in one direction', () => {
    expect(simplify([], 0.5)).toEqual([])
    expect(simplify([{ az: 90, alt: 5 }], 0.5)).toEqual([{ az: 90, alt: 5 }])
    const pillar = [{ az: 90, alt: 5 }, { az: 90, alt: 30 }]
    expect(apart(simplify(pillar, 0.5), pillar)).toBe(0)
  })
})

const yard = [
  { az: 0, alt: 10 },
  { az: 90, alt: 20 },
  { az: 180, alt: 30 },
  { az: 270, alt: 40 },
]

describe('movePoint', () => {
  test('returns a new line and leaves the old one alone', () => {
    const before = structuredClone(yard)
    const { points, index } = movePoint(yard, 1, { az: 100, alt: 25 })
    expect(points[index]).toEqual({ az: 100, alt: 25 })
    expect(yard).toEqual(before)
  })
  test('stops a degree short of a neighbor, from either side', () => {
    expect(movePoint(yard, 1, { az: 180, alt: 20 }).points[1]).toEqual({ az: 179, alt: 20 })
    expect(movePoint(yard, 1, { az: 250, alt: 20 }).points[1]).toEqual({ az: 179, alt: 20 })
    expect(movePoint(yard, 1, { az: 340, alt: 20 }).points[1]).toEqual({ az: 1, alt: 20 })
  })
  test('carries a point across north, keeping the line sorted', () => {
    const back = movePoint(yard, 0, { az: -5, alt: 12 })
    expect(back.index).toBe(3)
    expect(back.points.map((p) => p.az)).toEqual([90, 180, 270, 355])
    const forward = movePoint(back.points, 3, { az: 365, alt: 12 })
    expect(forward.index).toBe(0)
    expect(forward.points.map((p) => p.az)).toEqual([5, 90, 180, 270])
  })
  test('keeps the altitude from 0° to 90°', () => {
    expect(movePoint(yard, 1, { az: 90, alt: -7 }).points[1]?.alt).toBe(0)
    expect(movePoint(yard, 1, { az: 90, alt: 130 }).points[1]?.alt).toBe(90)
  })
  test('moves the only point anywhere, and one of two points past the other side', () => {
    expect(movePoint([{ az: 10, alt: 5 }], 0, { az: 200, alt: 6 }).points).toEqual([{ az: 200, alt: 6 }])
    const two = [{ az: 10, alt: 5 }, { az: 20, alt: 5 }]
    expect(movePoint(two, 0, { az: 200, alt: 5 }).points.map((p) => p.az)).toEqual([20, 200])
  })
  test('moves either half of a step at north without swapping them', () => {
    const { points } = parseHorizon('0 10\n180 20\n360 40')
    expect(points.map((p) => p.alt)).toEqual([40, 10, 20])
    expect(movePoint(points, 0, { az: 0, alt: 50 }).points.map((p) => p.alt)).toEqual([50, 10, 20])
    expect(movePoint(points, 0, { az: 350, alt: 40 }).points.map((p) => p.alt)).toEqual([10, 20, 40])
    expect(movePoint(points, 0, { az: 30, alt: 40 }).points[0]).toEqual({ az: 0, alt: 40 })
    expect(movePoint(points, 1, { az: 30, alt: 10 }).points.map((p) => p.az)).toEqual([0, 30, 180])
  })
  test('never carries a point further past a neighbor already closer than a degree', () => {
    const close = [{ az: 10, alt: 5 }, { az: 10.4, alt: 6 }, { az: 200, alt: 7 }]
    expect(movePoint(close, 0, { az: 12, alt: 5 }).points[0]?.az).toBe(10)
    expect(movePoint(close, 0, { az: 8, alt: 5 }).points[0]?.az).toBe(8)
  })
})

describe('addPoint', () => {
  test('adds on the line when no altitude is given, so the line is unchanged', () => {
    const { points, index } = addPoint(yard, 45)
    expect(points[index]).toEqual({ az: 45, alt: 15 })
    expect(points).toHaveLength(5)
    expect(apart(points, yard)).toBeCloseTo(0, 9)
  })
  test('takes a typed pair, turned into a compass direction and kept from 0° to 90°', () => {
    const { points, index } = addPoint(yard, -30, 95)
    expect(points[index]).toEqual({ az: 330, alt: 90 })
    expect(index).toBe(4)
  })
  test('changes the point already there, rather than adding one within a degree of it', () => {
    expect(addPoint(yard, 90.4, 55)).toEqual({ points: yard.map((p, i) => (i === 1 ? { az: 90, alt: 55 } : p)), index: 1 })
    expect(addPoint(yard, 359.6)).toEqual({ points: yard, index: 0 })
  })
  test('starts a line from nothing', () => {
    expect(addPoint([], 90, 20)).toEqual({ points: [{ az: 90, alt: 20 }], index: 0 })
    expect(addPoint([], 90)).toEqual({ points: [{ az: 90, alt: 0 }], index: 0 })
  })
})

describe('removePoint', () => {
  test('returns a new line without the point', () => {
    expect(removePoint(yard, 1).map((p) => p.az)).toEqual([0, 180, 270])
    expect(yard).toHaveLength(4)
  })
  test('keeps the last point, since a mask with none isn’t saved', () => {
    const one = [{ az: 0, alt: 10 }]
    expect(removePoint(one, 0)).toEqual(one)
  })
})

describe('forEditing', () => {
  test('simplifies only a line with too many points to drag', () => {
    const every = (/** @type {number} */ step) => Array.from({ length: 360 / step }, (_, i) => ({ az: i * step, alt: 10 }))
    expect(forEditing(every(1))).toHaveLength(1)
    const byHand = every(5)
    expect(forEditing(byHand)).toBe(byHand)
  })
})

describe('openHorizon', () => {
  test('is flat at the ground, with a point in each compass direction to drag', () => {
    expect(openHorizon().map((p) => p.az)).toEqual([0, 45, 90, 135, 180, 225, 270, 315])
    expect(openHorizon().every((p) => p.alt === 0)).toBe(true)
  })
})

describe('writing a .hzn file', () => {
  test('reads back as the same tree line', () => {
    const points = [{ az: 0, alt: 12 }, { az: 33.333333, alt: 20.666666 }, { az: 90.5, alt: -1.25 }, { az: 359.9, alt: 43 }]
    const back = parseHzn(toHzn(points))
    expect(back).toHaveLength(points.length)
    points.forEach(({ az, alt }, i) => {
      expect(back[i]?.az).toBeCloseTo(az, 2)
      expect(back[i]?.alt).toBeCloseTo(alt, 2)
    })
  })

  test('writes one "direction,altitude" pair per line', () => {
    expect(toHzn([{ az: 0, alt: 12 }, { az: 90.5, alt: 25.25 }])).toBe('0,12\n90.5,25.25\n')
  })

  test('writes at most 2 decimals, and no trailing zeros', () => {
    expect(toHzn([{ az: 33.333333, alt: 20.0 }])).toBe('33.33,20\n')
  })

  test('keeps a point just west of north before the one at north', () => {
    const points = [{ az: 0, alt: 30 }, { az: 180, alt: 10 }, { az: 359.999, alt: 5 }]
    expect(toHzn(points)).toBe('0,5\n0,30\n180,10\n')
    expect(treeAltitude(parseHzn(toHzn(points)), 90)).toBeCloseTo(treeAltitude(points, 90), 2)
  })

  test('writes nothing for no points', () => {
    expect(toHzn([])).toBe('')
  })

  test.each([
    ['Back fence', 'Back fence.hzn'],
    ['a/b:c', 'a-b-c.hzn'],
    ['  Summer "2"?  ', 'Summer -2--.hzn'],
    ['.hidden', 'hidden.hzn'],
    ['///', 'Tree line.hzn'],
    ['', 'Tree line.hzn'],
  ])('names the file for %j', (name, file) => {
    expect(hznFileName(name)).toBe(file)
  })
})
