import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { BRIGHT_STARS } from '../data/brightStars.js'
import { CHECK_CLEAR_DEG, CHECK_MAX_ALT, CHECK_MIN_ALT, brightObjects, sunAim, whyNothing } from './brightObjects.js'
import { moonAt } from './moon.js'

const chicago = { name: 'Chicago', lat: 41.9, lon: -87.6, elevM: 180, tz: 'America/Chicago' }
const cst = (/** @type {string} */ s) => new Date(`${s}:00-06:00`)

/** A made-up yard with trees the same height all round. */
const trees = (/** @type {number} */ alt) => [0, 90, 180, 270].map((az) => ({ az, alt }))
const open = trees(0)

// Worked out with astronomy-engine for Chicago in January 2027.
/** The sun is 59° down and the moon, nearly new, 58° down. */
const DARK = cst('2027-01-07T22:00')
/** The sun is 46° down, and the moon is 37° up in the east, 99% lit. */
const MOONLIT = cst('2027-01-22T21:00')
/** The sun is 11° up in the southwest, and the moon 29° up in the east, 82% lit. */
const DAY_WITH_MOON = cst('2027-01-18T15:30')
/** The sun is 26° up, due south. The moon is up beside it, but all but new. */
const DAY_THIN_MOON = cst('2027-01-07T12:00')
/** The sun is 60° up and the moon, 94% lit, is 37° below the horizon. */
const DAY_NO_MOON = cst('2027-06-21T10:00')
/** The sun is 9° down. The moon is 18° up, but only 9% lit. */
const DUSK_THIN_MOON = cst('2027-01-10T17:30')
/** Five minutes apart, either side of the sun being 6° down. The air makes it look half a degree higher. */
const TOO_LIGHT = cst('2027-01-08T17:05')
const DARK_ENOUGH = cst('2027-01-08T17:10')

const magnitude = (/** @type {string} */ id) => BRIGHT_STARS.find((star) => star.id === id)?.mag ?? NaN

describe('the bright star table', () => {
  // The rows of the IAU Catalog of Star Names it was taken from, copied unchanged. The fixture says from where.
  const rows = readFileSync(new URL('./fixtures/iau-star-names.txt', import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const [mag, , , , ra, dec] = line.slice(line.search(/ -?\d+\.\d\d +V /)).trim().split(/ +/)
      return { name: line.slice(0, 18).trim(), mag: Number(mag), ra: Number(ra), dec: Number(dec) }
    })

  test('matches its source to 0.01°, star for star', () => {
    expect(rows.map((row) => row.name).sort()).toEqual(BRIGHT_STARS.map((star) => star.name).sort())
    for (const { name, mag, ra, dec } of rows) {
      const star = BRIGHT_STARS.find((s) => s.name === name)
      expect(Math.abs((star?.ra ?? NaN) - ra), name).toBeLessThan(0.01)
      expect(Math.abs((star?.dec ?? NaN) - dec), name).toBeLessThan(0.01)
      expect(star?.mag, name).toBe(mag)
    }
  })
  test('is in order of brightness, each with its own id', () => {
    const mags = BRIGHT_STARS.map((star) => star.mag)
    expect(mags).toEqual([...mags].sort((a, b) => a - b))
    expect(new Set(BRIGHT_STARS.map((star) => star.id)).size).toBe(BRIGHT_STARS.length)
  })
})

describe('what north can be checked on', () => {
  test('a dark night with the moon down: stars, brightest first, none too low or too high', () => {
    const found = brightObjects(chicago, DARK, open)
    expect(found.length).toBeGreaterThan(3)
    expect(new Set(found.map((o) => o.kind))).toEqual(new Set(['star']))
    expect(found[0]?.name).toBe('Sirius')
    const mags = found.map((o) => magnitude(o.id))
    expect(mags).toEqual([...mags].sort((a, b) => a - b))
    for (const { alt } of found) {
      expect(alt).toBeGreaterThanOrEqual(CHECK_MIN_ALT)
      expect(alt).toBeLessThanOrEqual(CHECK_MAX_ALT)
    }
    // Capella is nearly overhead then, and Canopus never rises in Chicago.
    expect(found.map((o) => o.id)).not.toContain('capella')
    expect(found.map((o) => o.id)).not.toContain('canopus')
  })
  test('a moonlit night lists the moon first, where it is', () => {
    const [moon, ...stars] = brightObjects(chicago, MOONLIT, open)
    expect(moon).toEqual({ id: 'moon', name: 'Moon', kind: 'moon', az: expect.closeTo(100, 0), alt: expect.closeTo(37.4, 0) })
    expect(moon?.alt).toBeCloseTo(moonAt(chicago, MOONLIT).alt, 1)
    expect(stars.length).toBeGreaterThan(0)
    expect(stars.every((o) => o.kind === 'star')).toBe(true)
  })
  test('by day only a well-lit moon is listed', () => {
    expect(brightObjects(chicago, DAY_WITH_MOON, open).map((o) => o.id)).toEqual(['moon'])
    expect(brightObjects(chicago, DAY_THIN_MOON, open)).toEqual([])
    expect(brightObjects(chicago, DAY_NO_MOON, open)).toEqual([])
    expect(whyNothing(chicago, DAY_NO_MOON)).toBe('daylight')
  })
  test('a thin moon is left out at dusk too', () => {
    const found = brightObjects(chicago, DUSK_THIN_MOON, open)
    expect(found.length).toBeGreaterThan(0)
    expect(found.map((o) => o.id)).not.toContain('moon')
  })
  test('stars wait until the sun really is 6° down, not until it looks it', () => {
    expect(brightObjects(chicago, TOO_LIGHT, open)).toEqual([])
    expect(whyNothing(chicago, TOO_LIGHT)).toBe('daylight')
    expect(brightObjects(chicago, DARK_ENOUGH, open).length).toBeGreaterThan(0)
    expect(whyNothing(chicago, DARK_ENOUGH)).toBe('none-up')
  })
  test('trees hide what is behind them, and 5° above', () => {
    expect(CHECK_CLEAR_DEG).toBe(5)
    const all = brightObjects(chicago, MOONLIT, open)
    expect(all.some((o) => o.alt < 65)).toBe(true)
    expect(brightObjects(chicago, MOONLIT, trees(60))).toEqual(all.filter((o) => o.alt >= 65))
    expect(brightObjects(chicago, MOONLIT, trees(66))).toEqual([])
  })
  test('only the trees in its own direction count', () => {
    const east = [60, 140].map((az) => ({ az, alt: 80 }))
    const yard = [{ az: 59, alt: 0 }, ...east, { az: 141, alt: 0 }]
    const found = brightObjects(chicago, MOONLIT, yard)
    expect(found.map((o) => o.id)).not.toContain('moon')
    expect(found.length).toBeGreaterThan(0)
  })
  test('a yard with no line yet hides nothing', () => {
    expect(brightObjects(chicago, MOONLIT, [])).toEqual(brightObjects(chicago, MOONLIT, open))
  })
})

test('sunAim is where the sun is', () => {
  expect(sunAim(chicago, DAY_THIN_MOON)).toEqual({ az: expect.closeTo(180.9, 0), alt: expect.closeTo(25.8, 0) })
  expect(sunAim(chicago, DARK).alt).toBeLessThan(-50)
})
