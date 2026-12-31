import { describe, expect, test } from 'vitest'
import { altitudeCurve, altitudeLayout, clockTicks, hourAxis } from './altitudeChart.js'
import { altAz, clearWindows, nightOf, trackTarget } from './sky.js'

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

describe('hourAxis', () => {
  // City-center coordinates, as published.
  const chicago = { name: 'Chicago', lat: 41.8781, lon: -87.6298, elevM: 180, tz: 'America/Chicago' }
  /** @param {string} from @param {string} to */
  const span = (from, to) => ({ start: new Date(from), end: new Date(to) })
  const january = span('2027-01-08T18:16:00-06:00', '2027-01-09T05:38:00-06:00')
  const axis = (/** @type {ReturnType<typeof span>} */ over, width = 358, tz = 'America/Chicago') => hourAxis(over, tz, width)
  const hours = (/** @type {ReturnType<typeof axis>} */ marks) => marks.filter((m) => m.kind === 'hour')
  const names = (/** @type {ReturnType<typeof axis>} */ marks) => hours(marks).map((m) => m.label)
  const written = (/** @type {ReturnType<typeof axis>} */ marks) => marks.filter((m) => m.fits).map((m) => m.label)

  test('labels dark and dawn at the ends, with every other hour between on a phone', () => {
    const night = nightOf('2027-01-08', chicago)
    expect(night).not.toBeNull()
    const marks = axis(/** @type {NonNullable<typeof night>} */ (night))
    expect(marks[0]).toMatchObject({ kind: 'dark', label: 'Dark 6:16 PM', at: 0, fits: true })
    expect(marks.at(-1)).toMatchObject({ kind: 'dawn', label: 'Dawn 5:38 AM', at: 1, fits: true })
    expect(names(marks)).toEqual(['8 PM', '10 PM', '12 AM', '2 AM', '4 AM'])
  })

  test('places each hour by its time', () => {
    // 8 PM is 104 minutes into 682.
    expect(hours(axis(january))[0]?.at).toBeCloseTo(104 / 682, 6)
  })

  test('keeps the line and drops the label of an hour that nearly meets an end', () => {
    const marks = axis(january)
    expect(names(marks)).toContain('8 PM')
    expect(written(marks)).toEqual(['Dark 6:16 PM', '10 PM', '12 AM', '2 AM', 'Dawn 5:38 AM'])
  })

  test('writes an hour once there is room for it', () => {
    expect(written(axis(january, 868))).toEqual(expect.arrayContaining(['8 PM', '4 AM']))
  })

  test('marks every hour where there is room', () => {
    expect(names(axis(january, 868))).toHaveLength(11)
  })

  test('leaves no two labels touching at any width', () => {
    for (let width = 280; width <= 900; width++) {
      const boxes = axis(january, width)
        .filter((m) => m.fits)
        .map((m) => {
          // What 11 px text takes, measured: "Dawn 5:38 AM" is 76 px in Chromium.
          const wide = m.label.length * 6.3
          const left = m.kind === 'dark' ? 0 : m.kind === 'dawn' ? width - wide : m.at * width - wide / 2
          return { left, right: left + wide }
        })
      for (const [i, box] of boxes.slice(1).entries()) expect(box.left - (boxes[i]?.right ?? 0)).toBeGreaterThanOrEqual(3)
    }
  })

  test('doesn’t mark a dark or a dawn on the hour a second time', () => {
    const marks = axis(span('2027-01-08T18:00:00-06:00', '2027-01-09T06:00:00-06:00'), 868)
    expect(names(marks)).not.toContain('6 PM')
    expect(names(marks)).not.toContain('6 AM')
    expect(marks).toHaveLength(13)
    expect(marks[0]?.label).toBe('Dark 6:00 PM')
  })

  test('labels both ends of a short summer night', () => {
    const marks = axis(span('2027-06-21T23:40:00-05:00', '2027-06-22T01:50:00-05:00'))
    expect(names(marks)).toEqual(['12 AM'])
    expect(written(marks)).toEqual(['Dark 11:40 PM', 'Dawn 1:50 AM'])
  })

  test('keeps the site’s hours when the clocks go forward', () => {
    // 2 AM is skipped on March 14, 2027.
    const marks = axis(span('2027-03-13T20:30:00-06:00', '2027-03-14T05:30:00-05:00'), 868)
    expect(names(marks)).toEqual(['9 PM', '10 PM', '11 PM', '12 AM', '1 AM', '3 AM', '4 AM', '5 AM'])
    // Seven and a half hours pass between 8:30 PM and 4 AM, and eight in all.
    expect(hours(marks).find((m) => m.label === '3 AM')?.at).toBeCloseTo(5.5 / 8, 6)
  })

  test('marks the hour that comes twice when the clocks go back', () => {
    // 1 AM comes twice on November 7, 2027.
    const marks = axis(span('2027-11-06T22:30:00-05:00', '2027-11-07T03:30:00-06:00'), 868)
    expect(names(marks)).toEqual(['11 PM', '12 AM', '1 AM', '1 AM', '2 AM', '3 AM'])
    expect(hours(marks)[3]?.at).toBeCloseTo(3.5 / 6, 6)
  })

  test('reads the clock at the site, not the device', () => {
    const marks = axis(span('2027-01-08T13:00:00Z', '2027-01-08T17:00:00Z'), 868, 'Asia/Kathmandu')
    expect(marks[0]?.label).toBe('Dark 6:45 PM')
    expect(names(marks)).toEqual(['7 PM', '8 PM', '9 PM', '10 PM'])
  })
})
