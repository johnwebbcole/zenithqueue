import { describe, expect, test } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import { parseHzn, horizonFromMask, treeAltitude } from './horizon.js'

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
