import { describe, expect, test } from 'vitest'
import { addSamples, nothingFound, pixelAim } from './sweep.js'
import { cameraDirection, rotationMatrix, turnMatrix } from './trace.js'
import { drawFound, drawRows, keptHeights, restAfter } from './traceView.js'

const [width, height, focal] = [120, 160, 140]
const level = (/** @type {number} */ from, /** @type {number} */ to, alt = 20) =>
  Array.from({ length: to - from + 1 }, (_, i) => [0, 0, 0].map(() => ({ az: from + i, alt }))).flat()
const parts = (/** @type {{ az: number, alt: number }[]} */ samples, /** @type {import('./sweep.js').Mark[]} */ marks = []) => ({
  found: addSamples(nothingFound(), samples.map((sample) => ({ ...sample, t: 0 }))),
  marks,
})
const upright = (/** @type {number} */ heading, /** @type {number} */ up) => rotationMatrix(-heading, 90 + up, 0)
const look = { width, height, angle: 0, rows: [], aims: null }
const numbers = (/** @type {string} */ path) => [...path.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)])

describe('keptHeights', () => {
  test('is null where nothing was found, and joins what was', () => {
    const heights = keptHeights(parts(level(350, 359).concat(level(0, 10))))
    expect(heights).toHaveLength(720)
    for (const az of [350, 359.5, 0, 10]) expect(heights[az * 2], `${az}`).toBeCloseTo(20, 6)
    for (const az of [349.5, 10.5, 180]) expect(heights[az * 2], `${az}`).toBeNull()
    expect(keptHeights(parts([])).every((alt) => alt === null)).toBe(true)
  })
  test('runs straight along marks of one run', () => {
    const marks = [{ az: 100, alt: 10, t: 0, run: 1 }, { az: 120, alt: 30, t: 1, run: 1 }]
    expect(keptHeights(parts([], marks))[220]).toBeCloseTo(20, 6)
  })
})

describe('drawFound', () => {
  test('puts the line where it is as the phone is held now, not when it was found', () => {
    const heights = keptHeights(parts(level(60, 120)))
    const { kept } = drawFound({ heights, marks: [], look, matrix: upright(90, 20), focal })
    const middle = numbers(kept).find(([x]) => x === width / 2)
    expect(middle?.[1]).toBeCloseTo(height / 2, 6)
    const lower = drawFound({ heights, marks: [], look, matrix: upright(90, 30), focal })
    expect(numbers(lower.kept).find(([x]) => x === width / 2)?.[1]).toBeGreaterThan(height / 2 + 20)
  })
  test('in landscape, the frame’s rows run along the phone’s long side', () => {
    const heights = keptHeights(parts(level(60, 120)))
    // The phone's top to the left, looking at 90° and 20° up.
    const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = upright(90, 20)
    /** @type {import('./trace.js').Matrix} */
    const matrix = [m1, -m0, m2, m4, -m3, m5, m7, -m6, m8]
    expect(cameraDirection(matrix).height).toBeCloseTo(20, 6)
    const { kept } = drawFound({ heights, marks: [], look: { ...look, width: 160, height: 120, angle: 90 }, matrix, focal })
    const across = numbers(kept)
    expect(across.find(([x]) => x === 80)?.[1]).toBeCloseTo(60, 6)
    expect(Math.max(...across.map(([x]) => x ?? 0)) - Math.min(...across.map(([x]) => x ?? 0))).toBeGreaterThan(140)
  })
  test('what is only seen is drawn where nothing is kept, and marks are where they were made', () => {
    const matrix = upright(90, 20)
    const rows = new Array(width).fill(80)
    const aims = rows.map((row, x) => {
      const { heading, height: alt } = pixelAim(matrix, focal, x + 0.5, row, width, height)
      return { az: heading ?? 0, alt }
    })
    const marks = [{ az: 90, alt: 20 }]
    const drawn = drawFound({ heights: keptHeights(parts(level(60, 90))), marks, look: { ...look, rows, aims }, matrix, focal })
    const xs = numbers(drawn.seen).map(([x]) => x ?? 0)
    expect(Math.min(...xs)).toBeGreaterThan(58)
    expect(Math.max(...xs)).toBeCloseTo(119.5, 1)
    expect(drawn.marks).toEqual([{ x: expect.closeTo(60, 6), y: expect.closeTo(80, 6) }])
    // Turned away, none of it is in the picture.
    expect(drawFound({ heights: keptHeights(parts([])), marks, look: { ...look, rows, aims }, matrix: turnMatrix(matrix, 180), focal })).toEqual({
      kept: '',
      seen: '',
      marks: [],
    })
  })
})

test('drawRows breaks where a column has no row, at the frame’s edges, and at a wall', () => {
  const rows = [null, 50, 51, 52, 160, 50, 50, 100, 100, 0]
  expect(drawRows({ ...look, rows })).toBe('M1.5 50.0L2.5 51.0L3.5 52.0M5.5 50.0L6.5 50.0M7.5 100.0L8.5 100.0')
})

test('a slow phone rests for half as long as a frame took', () => {
  expect(restAfter(20)).toBe(180)
  expect(restAfter(400)).toBe(200)
})
