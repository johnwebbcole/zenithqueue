import { describe, expect, test } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { parseHzn } from './horizon.js'
import { altAz, clearWindows, meridianCrossing, nightOf, trackTarget } from './sky.js'

// City-center coordinates, as published. The real site stays in private/.
const huntsville = { name: 'Huntsville', lat: 34.7304, lon: -86.5861, elevM: 190, tz: 'America/Chicago' }
const apia = { name: 'Apia', lat: -13.83, lon: -171.77, elevM: 0, tz: 'Pacific/Apia' }
const M1 = { ra: 83.6331, dec: 22.0145 }
const M76 = { ra: 25.582, dec: 51.5755 }
const HEART = { ra: 38.173, dec: 61.4569 }
const ROSETTE = { ra: 97.98, dec: 4.94 }
const cst = (/** @type {string} */ s) => new Date(`${s}:00-06:00`)
const minutesApart = (/** @type {Date} */ a, /** @type {Date} */ b) => Math.abs(+a - +b) / 60000
/**
 * @template T
 * @param {T | null | undefined} value
 * @returns {T}
 */
const must = (value) => {
  if (value == null) throw new Error('expected a value')
  return value
}
const night = must(nightOf('2027-01-08', huntsville))
const dateAt = (/** @type {Date} */ time, /** @type {string} */ timeZone) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(time)

test('M1 peaks at 77 degrees near 10:10 PM on January 8, 2027', () => {
  const track = trackTarget(M1, huntsville, night.start, night.end)
  const peak = track.reduce((a, b) => (b.alt > a.alt ? b : a))
  expect(peak.alt).toBeCloseTo(77.3, 0)
  expect(minutesApart(peak.time, cst('2027-01-08T22:10'))).toBeLessThanOrEqual(5)
})

test('a target near the pole sits near the site latitude, due north', () => {
  const p = altAz({ ra: 0, dec: 89.99 }, huntsville, cst('2027-01-08T22:00'))
  expect(p.alt).toBeCloseTo(34.73, 0)
  expect(Math.min(p.az, 360 - p.az)).toBeLessThan(1)
})

describe('meridianCrossing', () => {
  const sydney = { name: 'Sydney', lat: -33.87, lon: 151.21, elevM: 0, tz: 'Australia/Sydney' }
  const ORION = { ra: 83.82, dec: -5.39 }
  const CARINA = { ra: 161.26, dec: -59.68 }

  test('M1 crosses due south near 10:10 PM on January 8, 2027', () => {
    const crossing = must(meridianCrossing(M1, huntsville, night))
    expect(minutesApart(crossing, cst('2027-01-08T22:10'))).toBeLessThanOrEqual(3)
    // 0.02° of direction is under 2 seconds of time this high up.
    expect(altAz(M1, huntsville, crossing).az).toBeCloseTo(180, 1)
  })

  test('a crossing in daylight gives null', () => {
    // Half a turn from M1, so it crosses near 10:10 AM.
    expect(meridianCrossing({ ra: M1.ra + 180, dec: 22 }, huntsville, night)).toBeNull()
  })

  test('counts a crossing up to the end of the night, and none after it', () => {
    const crossing = must(meridianCrossing(M1, huntsville, night))
    const until = (/** @type {number} */ ms) => ({ start: night.start, end: new Date(+crossing + ms) })
    expect(meridianCrossing(M1, huntsville, until(1000))).toEqual(crossing)
    expect(meridianCrossing(M1, huntsville, until(-1000))).toBeNull()
  })

  test('a target that never sets gives only its upper crossing', () => {
    const crossing = must(meridianCrossing(HEART, huntsville, night))
    const { alt, az } = altAz(HEART, huntsville, crossing)
    expect(Math.min(az, 360 - az)).toBeLessThan(0.1)
    // North of the zenith by the difference between declination and latitude. Below the pole it would be at 6°.
    expect(alt).toBeCloseTo(90 - (61.56 - 34.73), 0)

    // Half a turn away, the lower crossing is the one in the night.
    expect(meridianCrossing({ ra: HEART.ra + 180, dec: HEART.dec }, huntsville, night)).toBeNull()
  })

  test('from the south, the Orion Nebula crosses due north and the Carina Nebula due south', () => {
    const southern = must(nightOf('2027-01-20', sydney))
    const orion = altAz(ORION, sydney, must(meridianCrossing(ORION, sydney, southern)))
    expect(Math.min(orion.az, 360 - orion.az)).toBeLessThan(0.1)
    expect(orion.alt).toBeCloseTo(90 - (33.87 - 5.39), 0)
    const carina = altAz(CARINA, sydney, must(meridianCrossing(CARINA, sydney, southern)))
    expect(carina.az).toBeCloseTo(180, 0)
    expect(carina.alt).toBeCloseTo(90 - (59.82 - 33.87), 0)
  })
})

describe('nightOf', () => {
  test('runs from evening to morning astronomical twilight', () => {
    expect(minutesApart(night.start, cst('2027-01-08T18:25'))).toBeLessThan(10)
    expect(minutesApart(night.end, cst('2027-01-09T05:22'))).toBeLessThan(10)
  })
  test('returns the night asked for where the clock is far from solar time', () => {
    const found = must(nightOf('2027-01-08', apia))
    expect(dateAt(found.start, apia.tz)).toBe('2027-01-08')
    expect(dateAt(found.end, apia.tz)).toBe('2027-01-09')
  })
  // US clocks change on March 14 and November 7, 2027.
  test.each(['2027-03-13', '2027-03-14', '2027-11-06', '2027-11-07'])(
    'returns the night of %s, beside a daylight saving change',
    (date) => {
      expect(dateAt(must(nightOf(date, huntsville)).start, huntsville.tz)).toBe(date)
    },
  )
  // A date field passes through years like this while one is being typed.
  test('keeps a two-digit year instead of adding 1900 to it', () => {
    const found = must(nightOf('0027-01-08', huntsville))
    expect(minutesApart(found.start, new Date('0027-01-09T00:00:00Z'))).toBeLessThan(24 * 60)
  })
  test('reports no darkness where the sun never gets 18 degrees down', () => {
    expect(nightOf('2027-06-21', { ...huntsville, lat: 60 })).toBeNull()
  })
})

describe('clearWindows', () => {
  const at = (/** @type {number} */ min) => new Date(Date.UTC(2027, 0, 9) + min * 60000)
  const track = (/** @type {number[]} */ alts, az = 90) =>
    alts.map((alt, i) => ({ time: at(i * 5), alt, az }))

  test('keeps the margin above the trees', () => {
    const trees = [{ az: 0, alt: 40 }]
    const w = clearWindows(track([41, 42, 43, 44, 41]), trees, { minAltDeg: 30, marginDeg: 2 })
    expect(w).toEqual([{ start: at(5), end: at(15), minutes: 10, endsBecause: 'trees' }])
  })
  test('says when the altitude floor ends a window, not the trees', () => {
    const w = clearWindows(track([35, 32, 29]), [{ az: 0, alt: 10 }], { minAltDeg: 30, marginDeg: 2 })
    expect(w).toEqual([{ start: at(0), end: at(5), minutes: 5, endsBecause: 'low' }])
  })
  test('splits around a tree and ends the last window at dawn', () => {
    const w = clearWindows(track([50, 50, 20, 50, 50]), [], { minAltDeg: 30, marginDeg: 2 })
    expect(w.map((x) => x.endsBecause)).toEqual(['low', 'dawn'])
  })
  // A single clear step starts and ends at the same time, so there is no time to shoot in it.
  test.each([
    ['between two blocked steps', [20, 50, 20]],
    ['on the first step of the night', [50, 20, 20]],
    ['on the last step before dawn', [20, 20, 50]],
    ['as the only step of the night', [50]],
  ])('leaves out one clear step %s', (_name, alts) => {
    expect(clearWindows(track(alts), [], { minAltDeg: 30, marginDeg: 2 })).toEqual([])
  })
  test('keeps two clear steps as 5 minutes', () => {
    const w = clearWindows(track([20, 50, 50, 20]), [], { minAltDeg: 30, marginDeg: 2 })
    expect(w).toEqual([{ start: at(5), end: at(10), minutes: 5, endsBecause: 'low' }])
  })
  test('keeps the real windows either side of one clear step', () => {
    const w = clearWindows(track([50, 50, 20, 50, 20, 50, 50]), [], { minAltDeg: 30, marginDeg: 2 })
    expect(w.map((x) => [x.start, x.end])).toEqual([
      [at(0), at(5)],
      [at(25), at(30)],
    ])
  })
  test('splits around steps the check refuses, as trees do, and says it was the moon', () => {
    const w = clearWindows(
      track([50, 50, 50, 50, 50]),
      [],
      { minAltDeg: 30, marginDeg: 2 },
      (time) => +time !== +at(10),
    )
    expect(w.map((x) => [x.start, x.end, x.endsBecause])).toEqual([
      [at(0), at(5), 'moon'],
      [at(15), at(20), 'dawn'],
    ])
  })
  test('blames the trees when they and the moon end a window together', () => {
    const w = clearWindows(track([50, 50, 20]), [{ az: 0, alt: 40 }], { minAltDeg: 30, marginDeg: 2 }, (t) => t < at(10))
    expect(w[0]?.endsBecause).toBe('trees')
  })
  test('returns nothing for a target that never clears', () => {
    expect(clearWindows(track([10, 12]), [], { minAltDeg: 30, marginDeg: 2 })).toEqual([])
  })
})

const hzn = new URL('../../Back Yard 4.hzn', import.meta.url)
describe.skipIf(!existsSync(hzn))('Back Yard 4 on January 8, 2027', () => {
  const windows = (/** @type {{ra:number,dec:number}} */ t) =>
    clearWindows(trackTarget(t, huntsville, night.start, night.end), parseHzn(readFileSync(hzn, 'utf8')), {
      minAltDeg: 30,
      marginDeg: 2,
    })

  test('the Heart Nebula is clear until 10:50 PM', () => {
    expect(minutesApart(must(windows(HEART).at(0)).end, cst('2027-01-08T22:50'))).toBeLessThanOrEqual(5)
  })
  test('the Rosette has two windows, either side of the southwestern trees', () => {
    const w = windows(ROSETTE)
    expect(w).toHaveLength(2)
    const [first, second] = [must(w[0]), must(w[1])]
    expect(minutesApart(first.start, cst('2027-01-08T19:25'))).toBeLessThanOrEqual(5)
    expect(minutesApart(first.end, cst('2027-01-09T00:40'))).toBeLessThanOrEqual(5)
    expect(minutesApart(second.start, cst('2027-01-09T01:55'))).toBeLessThanOrEqual(5)
  })
  test('M76 is clear for about 245 minutes', () => {
    expect(Math.abs(must(windows(M76)[0]).minutes - 245)).toBeLessThanOrEqual(10)
  })
})
