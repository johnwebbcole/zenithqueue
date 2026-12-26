import { describe, expect, it } from 'vitest'
import { horizonLayout } from './horizonChart.js'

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
