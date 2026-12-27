import { describe, expect, it, test } from 'vitest'
import { editorLayout, editorTicks, horizonLayout, outline, viewShowing } from './horizonChart.js'

const names = (/** @type {number} */ width) => horizonLayout(width).compass.map(({ name }) => name)
const eight = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N']

describe('horizonLayout', () => {
  it('keeps the laptop drawing, 770 units wide with a 720 by 180 plot', () => {
    for (const width of [770, 868, 1200]) {
      expect(horizonLayout(width)).toMatchObject({ viewWidth: 770, plotWidth: 720, plotHeight: 180 })
    }
  })

  it('never shrinks its units on a narrower screen, so 12px text stays 12px', () => {
    for (const width of [288, 358, 600, 769]) expect(horizonLayout(width).viewWidth).toBe(width)
  })

  it('is taller in proportion on a phone', () => {
    const { plotWidth, plotHeight } = horizonLayout(358)
    expect(plotHeight).toBeGreaterThanOrEqual(150)
    expect(plotHeight / plotWidth).toBeGreaterThan(180 / 720)
  })

  it('names all eight directions at phone widths', () => {
    expect(names(358)).toEqual(eight)
    expect(names(288)).toEqual(eight)
  })

  it('drops the in-between directions when they would touch', () => {
    expect(names(200)).toEqual(['N', 'E', 'S', 'W', 'N'])
  })

  it('places each direction by its azimuth, north at both ends', () => {
    expect(horizonLayout(770).compass.map(({ x }) => x)).toEqual([0, 90, 180, 270, 360, 450, 540, 630, 720])
    expect(horizonLayout(200).compass.map(({ x }) => x)).toEqual([0, 37.5, 75, 112.5, 150])
  })

  it('still has a plot before the screen has a width', () => {
    expect(horizonLayout(0).plotWidth).toBeGreaterThan(0)
  })
})

describe('editorLayout', () => {
  test('shows about 90° at a time on a phone, and the whole circle on a laptop', () => {
    expect(editorLayout(358)).toMatchObject({ span: 90, width: 358 })
    expect(editorLayout(868).span).toBe(360)
  })
})

describe('editorTicks', () => {
  test('marks every 30° with compass names at the 45s, across north', () => {
    expect(editorTicks(315, 90)).toEqual([
      { offset: 0, label: 'NW' },
      { offset: 15, label: '330°' },
      { offset: 45, label: 'N' },
      { offset: 75, label: '30°' },
      { offset: 90, label: 'NE' },
    ])
  })
  test('still marks them when a swipe leaves the view between whole degrees', () => {
    const ticks = editorTicks(187.4, 90)
    expect(ticks.map((t) => t.label)).toEqual(['210°', 'SW', '240°', 'W'])
    expect(ticks[0]?.offset).toBeCloseTo(22.6, 9)
  })
  test('marks only the eight directions on the whole circle', () => {
    expect(editorTicks(0, 360).map((t) => t.label)).toEqual(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N'])
  })
})

describe('outline', () => {
  const points = [{ az: 0, alt: 10 }, { az: 90, alt: 20 }, { az: 90, alt: 40 }, { az: 180, alt: 30 }]

  test('runs from one edge of the view to the other through every point in it, steps and all', () => {
    expect(outline(points, 45, 90).map((p) => ({ ...p, alt: Math.round(p.alt * 100) / 100 }))).toEqual([
      { offset: 0, alt: 15 },
      { offset: 45, alt: 20 },
      { offset: 45, alt: 40 },
      { offset: 90, alt: 35 },
    ])
  })
  test('joins the ends across north', () => {
    const line = outline(points, 315, 90)
    expect(line.map((p) => p.offset)).toEqual([0, 45, 90])
    expect(line[1]?.alt).toBe(10)
  })
})

describe('viewShowing', () => {
  test('leaves the view alone while the direction is in it, and otherwise centers on it', () => {
    expect(viewShowing(135, 90, 200)).toBe(135)
    expect(viewShowing(315, 90, 10)).toBe(315)
    expect(viewShowing(135, 90, 10)).toBe(325)
    expect(viewShowing(0, 360, 200)).toBe(0)
  })
})
