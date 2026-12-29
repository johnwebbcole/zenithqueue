import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { declination, toTrue } from './declination.js'
import { turnBetween } from './trace.js'

/** @param {number} lat  @param {number} lon  @param {number} [elevM] */
const at = (lat, lon, elevM = 0) => ({ name: 'Test', lat, lon, elevM, tz: 'UTC' })
const chicago = { name: 'Chicago', lat: 41.9, lon: -87.6, elevM: 180, tz: 'America/Chicago' }

/** @param {number} decimal  such as 2027.5 */
function dateOf(decimal) {
  const year = Math.floor(decimal)
  const start = Date.UTC(year, 0, 1)
  return new Date(start + (decimal - year) * (Date.UTC(year + 1, 0, 1) - start))
}

/** @param {string} name */
const rowsOf = (name) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => line.trim() && !line.startsWith('#'))
    .map((line) => line.trim().split(/\s+/).map(Number))

// Both files start with the year, the height in km, the latitude and the longitude.
const published = [
  { file: 'wmm2025-test-values.txt', count: 100, column: { deg: 4, north: 7, east: 8 } },
  { file: 'wmm2025-test-values-short.txt', count: 12, column: { deg: 10, north: 4, east: 5 } },
].flatMap(({ file, count, column }) => {
  const rows = rowsOf(file)
  if (rows.length !== count) throw new Error(`${file} has ${rows.length} rows, not ${count}`)
  return rows.map((row) => {
    const [year = NaN, km = NaN, lat = NaN, lon = NaN] = row
    const pick = (/** @type {number} */ i) => row[i] ?? NaN
    return { year, km, lat, lon, deg: pick(column.deg), north: pick(column.north), east: pick(column.east) }
  })
})

describe('the values published with the model', () => {
  test.each(published)('$year, $km km up, at $lat, $lon: $deg°', ({ year, km, lat, lon, deg, north, east }) => {
    const found = declination(at(lat, lon, km * 1000), dateOf(year)).deg
    expect(Math.abs(turnBetween(found, deg))).toBeLessThan(0.01)
    // The published angle is rounded to 0.01°. The field it comes from is given more finely.
    const finer = (Math.atan2(east, north) * 180) / Math.PI
    expect(Math.abs(turnBetween(found, finer))).toBeLessThan(0.001)
  })
})

test('Chicago’s compasses point a few degrees west of true north', () => {
  const { deg } = declination(chicago, new Date('2027-06-01T00:00:00Z'))
  expect(deg).toBeGreaterThan(-6)
  expect(deg).toBeLessThan(-2)
})

test.each([
  [90, 0],
  [90, -87.6],
  [-90, 0],
  [-90, 180],
])('it is a number at the pole, %d, %d', (lat, lon) => {
  const { deg } = declination(at(lat, lon), new Date('2027-06-01T00:00:00Z'))
  expect(deg).toBeGreaterThanOrEqual(-180)
  expect(deg).toBeLessThanOrEqual(180)
  // The pole isn't a special case: a few meters away the answer is all but the same.
  const beside = declination(at(lat - Math.sign(lat) * 0.0001, lon), new Date('2027-06-01T00:00:00Z')).deg
  expect(Math.abs(turnBetween(deg, beside))).toBeLessThan(0.01)
})

test.each([0, 52, -17])('the date line is one place from either side, at latitude %d', (lat) => {
  const date = new Date('2027-06-01T00:00:00Z')
  const { deg } = declination(at(lat, 180), date)
  expect(Number.isFinite(deg)).toBe(true)
  expect(declination(at(lat, -180), date).deg).toBeCloseTo(deg, 9)
})

test.each([
  ['2025-01-01T00:00:00Z', false],
  ['2029-12-31T23:59:59Z', false],
  ['2030-01-01T00:00:00Z', true],
  ['2031-06-01T00:00:00Z', true],
])('on %s, out of date is %s', (date, stale) => {
  const found = declination(chicago, new Date(date))
  expect(found.stale).toBe(stale)
  expect(Number.isFinite(found.deg)).toBe(true)
})

test.each([
  [358, 5, 3],
  [2, -5, 357],
  [90, 0, 90],
])('a compass heading of %d° with a correction of %d° is %d° true', (heading, deg, answer) => {
  expect(toTrue(heading, deg)).toBeCloseTo(answer, 9)
})
