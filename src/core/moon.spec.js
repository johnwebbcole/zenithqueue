import { describe, expect, test } from 'vitest'
import { moonAllows, moonAt, moonFrom, moonThrough } from './moon.js'
import { STEP_MINUTES, clearWindows } from './sky.js'

const chicago = { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' }
const cst = (/** @type {string} */ s) => new Date(`${s}:00-06:00`)
const later = (/** @type {Date} */ time, /** @type {number} */ minutes) => new Date(+time + minutes * 60_000)

/** @type {import('./gear.js').Filter} */
const broadband = { id: 'b', name: 'Broadband', passes: ['broadband'] }
/** @type {import('./gear.js').Filter} */
const dualBand = { id: 'd', name: 'Dual-band', passes: ['ha', 'oiii'] }
const allows = (/** @type {typeof broadband} */ filter, /** @type {number} */ alt, /** @type {number} */ lit, /** @type {number} */ distance) =>
  moonAllows(filter, { alt, lit, distance })

// Published by the US Naval Observatory for downtown Chicago on January 25, 2027:
// https://aa.usno.navy.mil/api/rstt/oneday?date=2027-01-25&coords=41.88,-87.63&tz=-6
const moonrise = cst('2027-01-25T21:12')

describe('moonAt', () => {
  test('rises at the published time', () => {
    expect(moonAt(chicago, later(moonrise, -STEP_MINUTES)).alt).toBeLessThan(0)
    expect(moonAt(chicago, later(moonrise, STEP_MINUTES)).alt).toBeGreaterThan(0)
  })
  test('is lit as published', () => {
    expect(Math.abs(moonAt(chicago, cst('2027-01-25T12:00')).lit - 0.86)).toBeLessThan(0.02)
  })
  test('gives the same answer when remembered', () => {
    const remembered = moonThrough(chicago)
    expect(remembered(moonrise)).toEqual(moonAt(chicago, moonrise))
    expect(remembered(new Date(moonrise))).toBe(remembered(moonrise))
  })
})

test('moonFrom measures the angle to a target, across 0 hours of right ascension', () => {
  const moon = { alt: 10, lit: 0.7, ra: 350, dec: 0 }
  expect(moonFrom({ ra: 30, dec: 0 }, moon)).toEqual({ alt: 10, lit: 0.7, distance: expect.closeTo(40, 6) })
  expect(moonFrom({ ra: 350, dec: 90 }, moon).distance).toBeCloseTo(90, 6)
})

describe('moonAllows', () => {
  test('broadband needs the moon down, however thin or far away it is', () => {
    expect(allows(broadband, 0.1, 0.02, 170)).toBe(false)
    expect(allows(broadband, -0.1, 1, 5)).toBe(true)
  })
  test.each([
    [39, 0.51, false],
    [40, 0.51, true],
    [41, 0.51, true],
    [39, 0.5, true],
    [39, 0.49, true],
    [41, 0.49, true],
  ])('dual-band at %s° from a moon lit %s: %s', (distance, lit, expected) => {
    expect(allows(dualBand, 30, lit, distance)).toBe(expected)
  })
  test('dual-band ignores a moon below the horizon', () => {
    expect(allows(dualBand, -0.1, 1, 5)).toBe(true)
  })
})

test('moonrise ends a broadband window, with nothing else in the way', () => {
  const target = { ra: 0, dec: 89 }
  const moon = moonThrough(chicago)
  const track = Array.from({ length: 49 }, (_, i) => ({ time: later(cst('2027-01-25T19:00'), i * 5), alt: 50, az: 0 }))
  const windows = clearWindows(track, [], { minAltDeg: 30, marginDeg: 2 }, (time) =>
    moonAllows(broadband, moonFrom(target, moon(time))),
  )
  expect(windows).toEqual([{ start: cst('2027-01-25T19:00'), end: expect.any(Date), minutes: 130, endsBecause: 'moon' }])
  expect(Math.abs(+(windows[0]?.end ?? 0) - +moonrise) / 60_000).toBeLessThanOrEqual(STEP_MINUTES)
})
