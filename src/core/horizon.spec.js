import { describe, expect, test } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import { compassName, parseHzn, horizonFromMask, raiseTrees, treeAltitude } from './horizon.js'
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
