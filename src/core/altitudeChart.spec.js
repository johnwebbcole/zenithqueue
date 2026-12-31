import { describe, expect, test } from 'vitest'
import {
  altitudeCurve,
  altitudeLayout,
  clockTicks,
  directionMarks,
  directionNow,
  directionSpan,
  directionStretches,
  hourAxis,
  turnDirections,
} from './altitudeChart.js'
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

  test('keeps the direction of each step', () => {
    expect(altitudeCurve(track, tree, limits).map((p) => p.az)).toEqual(track.map((p) => p.az))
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

/** A track with a step every 5 minutes, facing the directions given. */
const facing = (/** @type {number[]} */ ...directions) =>
  directions.map((az, i) => ({ time: new Date(Date.UTC(2027, 0, 9, 0, 5 * i)), alt: 45, az }))

describe('directionStretches', () => {
  // City-center coordinates, as published.
  const chicago = { name: 'Chicago', lat: 41.8781, lon: -87.6298, elevM: 180, tz: 'America/Chicago' }
  const evening = new Date('2027-01-08T18:16:00-06:00')
  const morning = new Date('2027-01-09T05:38:00-06:00')
  const through = (/** @type {number} */ ra, /** @type {number} */ dec) =>
    directionStretches(trackTarget(sky(ra, dec), chicago, evening, morning))
  /** A clock time on the night of January 8, in Chicago. */
  const local = (/** @type {string} */ time) => new Date(`2027-01-0${time < '12' ? 9 : 8}T${time}:00-06:00`)

  test.each([
    [
      'the Tadpoles Nebula',
      [80.675, 33.36667],
      [['E', '18:20'], ['SE', '20:45'], ['S', '21:45'], ['SW', '22:20'], ['W', '23:20'], ['NW', '03:35']],
    ],
    [
      // It passes through 0° without a south stretch or a gap.
      'the Owl Nebula, north of the site',
      [168.69879, 55.01903],
      [['N', '18:20'], ['NE', '18:40'], ['N', '03:15'], ['NW', '04:35']],
    ],
  ])('follows %s through the night', (_name, [ra = 0, dec = 0], expected) => {
    const found = through(ra, dec)
    expect(found.map((s) => s.letters)).toEqual(expected.map(([letters]) => letters))
    for (const [i, { start }] of found.entries()) {
      expect(Math.abs(+start - +local(expected[i]?.[1] ?? ''))).toBeLessThanOrEqual(5 * MINUTE)
    }
  })

  test('gives no stretches for an empty track', () => {
    expect(directionStretches([])).toEqual([])
  })

  test('gives one step a stretch that starts and ends there', () => {
    const [step] = facing(180)
    expect(directionStretches(facing(180))).toEqual([{ letters: 'S', start: step?.time, end: step?.time }])
  })

  test('ends each stretch where the next starts, and the last on the last step', () => {
    const steps = facing(90, 91, 135, 136)
    expect(directionStretches(steps)).toEqual([
      { letters: 'E', start: steps[0]?.time, end: steps[2]?.time },
      { letters: 'SE', start: steps[2]?.time, end: steps[3]?.time },
    ])
  })

  test('joins the two sides of north', () => {
    expect(directionStretches(facing(350, 359, 1, 10)).map((s) => s.letters)).toEqual(['N'])
  })

  test('gives a target that comes back to a direction a second stretch', () => {
    expect(directionStretches(facing(0, 45, 45, 0)).map((s) => s.letters)).toEqual(['N', 'NE', 'N'])
  })

  test('turns the other way in the southern hemisphere, through north', () => {
    const sydney = { name: 'Sydney', lat: -33.8688, lon: 151.2093, elevM: 20, tz: 'Australia/Sydney' }
    // The Crab Nebula is north of Sydney, so it goes from northeast to northwest.
    const from = new Date('2027-01-08T21:00:00+11:00')
    const to = new Date('2027-01-09T02:00:00+11:00')
    const letters = directionStretches(trackTarget(sky(83.63321, 22.01447), sydney, from, to)).map((s) => s.letters)
    expect(letters).toEqual(['NE', 'N', 'NW'])
  })
})

describe('directionMarks', () => {
  const time = (/** @type {number} */ minutes) => new Date(Date.UTC(2027, 0, 9, 0, minutes))
  // 100 minutes drawn 200 pixels wide, so a step is 10 pixels.
  const night = { start: time(0), end: time(100) }
  /** East for 8 steps, southeast for 1, south for 11. */
  const steps = facing(...Array(8).fill(90), 135, ...Array(12).fill(180))

  test('centers each letter over its stretch', () => {
    const marks = directionMarks(steps, night, 200)
    expect(marks.map((m) => m.letters)).toEqual(['E', 'SE', 'S'])
    // East runs from minute 0 to 40, south from 45 to 100.
    expect(marks[0]?.at).toBeCloseTo(0.2, 6)
    expect(marks[2]?.at).toBeCloseTo(0.725, 6)
  })

  test('has no room for a letter wider than its stretch', () => {
    expect(directionMarks(steps, night, 200).map((m) => m.fits)).toEqual([true, false, true])
    expect(directionMarks(steps, night, 800).map((m) => m.fits)).toEqual([true, true, true])
  })

  test('never lets two letters overlap', () => {
    const california = sky(60.81008, 36.36747)
    const chicago = { name: 'Chicago', lat: 41.8781, lon: -87.6298, elevM: 180, tz: 'America/Chicago' }
    const whole = { start: new Date('2027-01-08T18:16:00-06:00'), end: new Date('2027-01-09T05:38:00-06:00') }
    const across = trackTarget(california, chicago, whole.start, whole.end)
    for (const width of [312, 358, 770]) {
      let taken = 0
      for (const { at, letters, fits } of directionMarks(across, whole, width)) {
        if (!fits) continue
        const half = (letters.length * 6.5) / 2
        expect(at * width - half).toBeGreaterThanOrEqual(taken)
        taken = at * width + half
      }
    }
  })
})

describe('directions in words', () => {
  test('says where something is now', () => {
    expect(directionNow({ az: 92, alt: 45.6 })).toBe('In the east, 46° up')
  })

  test('says where a turn starts and ends', () => {
    expect(directionSpan({ az: 90, alt: 46 }, { az: 315, alt: 30.4 })).toBe('From east, 46° up, to northwest, 30° up')
  })

  test('looks at the target at the turn’s own start and end', () => {
    // The Tadpoles Nebula from Chicago. Heights from a separate calculation of altitude and azimuth.
    const chicago = { name: 'Chicago', lat: 41.8781, lon: -87.6298, elevM: 180, tz: 'America/Chicago' }
    const turn = { start: new Date('2027-01-08T20:00:00-06:00'), end: new Date('2027-01-09T01:00:00-06:00') }
    expect(turnDirections(sky(80.675, 33.36667), chicago, turn)).toBe('From east, 65° up, to west, 54° up')
  })
})
