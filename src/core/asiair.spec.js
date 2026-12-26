import { describe, expect, test } from 'vitest'
import { toAsiairPlan, toCoordinates } from './asiair.js'

/** @returns {import('./target.js').Target} */
const target = (/** @type {string} */ name, /** @type {number} */ ra, /** @type {number} */ dec) => ({
  id: name,
  names: [name],
  type: 'emission',
  ra,
  dec,
  sizeArcmin: [1, 1],
  sizeSource: 'catalog',
})

const degrees = (/** @type {number} */ whole, /** @type {number} */ m, /** @type {number} */ s) =>
  whole + m / 60 + s / 3600

// The rows the ASIAIR app shared back (issue #1). Sky positions only, nothing about a site.
const m97 = target('M 97', 15 * degrees(11, 14, 48), degrees(55, 1, 9))
const ngc2264 = target('NGC2264|NGC 2264', 15 * degrees(6, 40, 49), degrees(9, 52, 8))

/** The row for one target. */
const row = (/** @type {number} */ ra, /** @type {number} */ dec) =>
  toAsiairPlan([{ targetId: 'T' }], [target('T', ra, dec)]).split('\n')[1]

describe('toAsiairPlan', () => {
  test('writes what the ASIAIR app shares, character for character', () => {
    expect(toAsiairPlan([{ targetId: m97.id }, { targetId: ngc2264.id }], [ngc2264, m97])).toBe(
      'Name,RA,DEC,Angle\nM 97,11h 14m 48s,+55° 01′ 09″\nNGC2264|NGC 2264,06h 40m 49s,+09° 52′ 08″',
    )
  })

  test('writes a row for each block, in order', () => {
    const plan = toAsiairPlan([{ targetId: m97.id }, { targetId: ngc2264.id }, { targetId: m97.id }], [m97, ngc2264])
    expect(plan.split('\n').map((line) => line.split(',')[0])).toEqual(['Name', 'M 97', 'NGC2264|NGC 2264', 'M 97'])
  })

  test('signs a southern declination with a plain hyphen-minus', () => {
    expect(row(0, -degrees(20, 50, 2))).toBe('T,00h 00m 00s,-20° 50′ 02″')
  })

  test('keeps the sign between 0° and −1°', () => {
    expect(row(0, -degrees(0, 30, 0))).toBe('T,00h 00m 00s,-00° 30′ 00″')
    expect(row(0, -0.00001)).toBe('T,00h 00m 00s,+00° 00′ 00″')
  })

  test('writes right ascension near 0h, and wraps at 24h', () => {
    expect(row(15 * degrees(0, 0, 7), 0)).toBe('T,00h 00m 07s,+00° 00′ 00″')
    expect(row(359.999999, 0)).toBe('T,00h 00m 00s,+00° 00′ 00″')
  })

  test('carries seconds that round up to 60', () => {
    expect(row(15 * degrees(5, 59, 59.6), degrees(41, 59, 59.7))).toBe('T,06h 00m 00s,+42° 00′ 00″')
  })

  test('keeps a name from breaking the row', () => {
    const odd = target('Thor’s, Helmet\n', 0, 0)
    expect(toAsiairPlan([{ targetId: odd.id }], [odd]).split('\n')[1]).toBe("Thor's Helmet,00h 00m 00s,+00° 00′ 00″")
  })
})

describe('toCoordinates', () => {
  test('writes one target in plain words', () => {
    expect(toCoordinates(m97)).toBe('M 97: RA 11h 14m 48s, Dec +55° 01′ 09″ (J2000)')
  })
})
