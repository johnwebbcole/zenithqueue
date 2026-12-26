import { describe, expect, it } from 'vitest'
import { monthsFor } from './months.js'

const huntsville = { name: 'Huntsville', lat: 34.7304, lon: -86.5861, elevM: 190, tz: 'America/Chicago' }
const london = { name: 'London', lat: 51.5074, lon: -0.1278, elevM: 20, tz: 'Europe/London' }
const limits = { minAltDeg: 30, marginDeg: 2 }

const hours = (/** @type {{ ra: number, dec: number }} */ target, alt = 0, site = huntsville) =>
  monthsFor(target, { site, trees: [{ az: 0, alt }], limits, year: 2027 }).map((m) => m.minutes)

describe('monthsFor', () => {
  it('gives each month of the year in order', () => {
    const months = monthsFor({ ra: 83.8, dec: -5.4 }, { site: huntsville, trees: [{ az: 0, alt: 0 }], limits, year: 2027 })
    expect(months.map((m) => m.month)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
  })
  it('favors winter for a winter target', () => {
    const orion = hours({ ra: 83.8, dec: -5.4 })
    expect(orion[0]).toBeGreaterThan(300)
    expect(orion[11]).toBeGreaterThan(300)
    expect(orion[5]).toBe(0)
  })
  it('clears all of every night for a circumpolar target above the floor', () => {
    // Beside the pole, which stands 34.7° up here, so always over 30°.
    const months = hours({ ra: 30, dec: 89 })
    // The shortest dark night there is about 6 hours, and the longest about 11.
    expect(months.every((minutes) => (minutes ?? 0) > 5 * 60)).toBe(true)
    expect(months[11]).toBeGreaterThan((months[5] ?? 0) + 240)
  })
  it('is zero all year for one that never clears', () => {
    expect(hours({ ra: 30, dec: 20 }, 89)).toEqual(Array(12).fill(0))
  })
  it('says which months have no full dark, far north in summer', () => {
    const months = hours({ ra: 310, dec: 45 }, 0, london)
    expect(months[5]).toBeNull()
    expect(months[0]).not.toBeNull()
  })
})
