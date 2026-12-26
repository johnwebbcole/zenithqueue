import { describe, expect, test } from 'vitest'
import { altitudeCurve, altitudeLayout, clockTicks } from './altitudeChart.js'
import { altAz, clearWindows, trackTarget } from './sky.js'

// City-center coordinates, as published.
const huntsville = { name: 'Huntsville', lat: 34.7304, lon: -86.5861, elevM: 190, tz: 'America/Chicago' }
const MINUTE = 60_000
const limits = { minAltDeg: 30, marginDeg: 2 }

/** @param {number} ra @param {number} dec */
const sky = (ra, dec) => ({ ra, dec })

// Due south at the middle of the night.
const middle = new Date('2027-01-09T04:00:00Z')
const south = sky(83.6331, 0)
const night = { start: new Date(+middle - 150 * MINUTE), end: new Date(+middle + 150 * MINUTE) }
const track = trackTarget(south, huntsville, night.start, night.end)

/** One tall tree across the target's path in the middle of the night. */
const { az } = altAz(south, huntsville, middle)
const tree = [
  { az: az - 6, alt: 0 },
  { az: az - 5, alt: 89 },
  { az: az + 5, alt: 89 },
  { az: az + 6, alt: 0 },
]

/** The first time of each run of points at or above their limit. */
const risesAbove = (/** @type {ReturnType<typeof altitudeCurve>} */ curve) =>
  curve.filter((p, i) => p.alt >= p.limit && !((curve[i - 1]?.alt ?? -90) >= (curve[i - 1]?.limit ?? 90))).map((p) => +p.time)

const windowStarts = (
  /** @type {import('./sky.js').TrackPoint[]} */ points,
  /** @type {import('./horizon.js').HorizonPoint[]} */ trees,
) => clearWindows(points, trees, limits).map((w) => +w.start)

describe('altitudeCurve', () => {
  test.each([
    ['one window', [], 1],
    ['two windows', tree, 2],
    ['no window', [{ az: 0, alt: 80 }], 0],
  ])('first passes the limit on the step each window starts, with %s', (_name, trees, count) => {
    const starts = risesAbove(altitudeCurve(track, trees, limits))
    expect(starts).toHaveLength(count)
    expect(starts).toEqual(windowStarts(track, trees))
  })

  test('keeps every step of the track, with its time and altitude', () => {
    const curve = altitudeCurve(track, tree, limits)
    expect(curve.map((p) => [p.time, p.alt])).toEqual(track.map((p) => [p.time, p.alt]))
  })

  test('with no tree line, the limit is the floor', () => {
    const curve = altitudeCurve(track, [], limits)
    expect(curve.every((p) => p.treeAlt === 0 && p.limit === 30)).toBe(true)
  })

  test('takes the higher of the floor and the trees plus the margin', () => {
    const at = (/** @type {number} */ alt) => altitudeCurve(track, [{ az: 0, alt }], limits)[0]
    expect(at(10)).toMatchObject({ treeAlt: 10, limit: 30 })
    expect(at(28)).toMatchObject({ treeAlt: 28, limit: 30 })
    expect(at(40)).toMatchObject({ treeAlt: 40, limit: 42 })
  })

  test('reads the trees either side of north for a target that crosses it', () => {
    // Close to the pole and at its lowest in the middle of the night, it passes from west of north to east.
    const polar = sky(263.6, 85)
    const around = trackTarget(polar, huntsville, night.start, night.end)
    const directions = around.map((p) => p.az)
    expect(directions.some((a) => a > 270)).toBe(true)
    expect(directions.some((a) => a < 90)).toBe(true)
    // Trees rise from 20° at 355° to 50° at 5°, so 35° due north.
    const trees = [
      { az: 5, alt: 50 },
      { az: 355, alt: 20 },
    ]
    const curve = altitudeCurve(around, trees, limits)
    for (const [i, { treeAlt }] of curve.entries()) {
      const a = directions[i] ?? 0
      const signed = a > 180 ? a - 360 : a
      if (Math.abs(signed) <= 5) expect(treeAlt).toBeCloseTo(35 + 3 * signed, 6)
    }
    expect(risesAbove(curve)).toEqual(windowStarts(around, trees))
  })
})

describe('clockTicks', () => {
  const ticks = (/** @type {string} */ from, /** @type {string} */ to, /** @type {number} */ every, tz = 'America/Chicago') =>
    clockTicks({ start: new Date(from), end: new Date(to) }, tz, every).map((t) => t.toISOString().slice(11, 16))

  test('marks every other hour on the clock at the site', () => {
    // 6:52 PM to 11:10 PM in Chicago.
    expect(ticks('2027-01-09T00:52:00Z', '2027-01-09T05:10:00Z', 2)).toEqual(['02:00', '04:00'])
  })

  test('counts hours at the site, also where the zone is off by a quarter hour', () => {
    expect(ticks('2027-01-08T13:00:00Z', '2027-01-08T15:00:00Z', 1, 'Asia/Kathmandu')).toEqual(['13:15', '14:15'])
  })
})

describe('altitudeLayout', () => {
  test('draws at the width it is shown', () => {
    for (const width of [288, 358, 770, 1000]) {
      expect(altitudeLayout(width)).toEqual({ viewWidth: width, left: 32, right: 14, plotWidth: width - 46 })
    }
  })

  test.each([0, 20, 46])('keeps a plot to draw in at a width of %i', (width) => {
    const { viewWidth, left, right, plotWidth } = altitudeLayout(width)
    expect(plotWidth).toBeGreaterThan(0)
    expect(viewWidth).toBe(left + plotWidth + right)
  })
})
