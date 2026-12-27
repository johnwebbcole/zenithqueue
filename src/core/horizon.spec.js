import { describe, expect, test } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import {
  chooseHorizonFiles,
  compassName,
  horizonFromMask,
  parseHorizon,
  parseHzn,
  raiseTrees,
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
