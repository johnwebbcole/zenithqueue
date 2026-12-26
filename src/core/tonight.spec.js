import { describe, expect, test } from 'vitest'
import { RIGS } from '../data/gear.js'
import { TARGETS } from '../data/targets.js'
import { altAz, clearWindows, nightOf, trackTarget } from './sky.js'
import { MARGIN_DEG, MIN_WINDOW_MINUTES, clearTargets, clockTime, tonightAt } from './tonight.js'

// City-center coordinates, as published.
const huntsville = { name: 'Huntsville', lat: 34.7304, lon: -86.5861, elevM: 190, tz: 'America/Chicago' }
const rig = /** @type {import('./gear.js').Rig} */ (RIGS[0])
const MINUTE = 60_000

/** @returns {import('./target.js').Target} */
const at = (/** @type {string} */ id, /** @type {number} */ ra, /** @type {number} */ dec) => ({
  id,
  names: [id],
  type: 'galaxy',
  ra,
  dec,
  sizeArcmin: [10, 5],
  sizeSource: 'estimated',
})

// Next to the pole, so it stays at about 34.7° (the site's latitude) all night.
const polar = at('polar', 0, 89.99)
const start = new Date('2027-01-09T02:00:00Z')
const nightLasting = (/** @type {number} */ minutes) => ({ start, end: new Date(+start + minutes * MINUTE) })
const flat = (/** @type {number} */ alt) => [{ az: 0, alt }]
const list = (/** @type {Partial<Parameters<typeof clearTargets>[1]>} */ options, targets = [polar]) =>
  clearTargets(targets, { site: huntsville, trees: [], rig, night: nightLasting(300), ...options })

test('shares the margin and the shortest window', () => {
  expect(MARGIN_DEG).toBe(2)
  expect(MIN_WINDOW_MINUTES).toBe(90)
})

describe('clearTargets', () => {
  test('hides a target clear for 85 minutes and shows one clear for 90', () => {
    expect(list({ night: nightLasting(85) })).toEqual([])
    expect(list({ night: nightLasting(90) })[0]?.windows.map((w) => w.minutes)).toEqual([90])
  })

  test('keeps the margin above the trees', () => {
    expect(list({ trees: flat(32) })).toHaveLength(1)
    expect(list({ trees: flat(33) })).toEqual([])
  })

  test("takes the altitude floor from the rig, with or without a tree line", () => {
    expect(list({})).toHaveLength(1)
    expect(list({ rig: { ...rig, minAltDeg: 40 } })).toEqual([])
  })

  // Due south in the middle of the night, with one tall tree across its path there.
  const middle = new Date('2027-01-09T04:00:00Z')
  const south = at('south', 83.6331, 0)
  const { az } = altAz(south, huntsville, middle)
  const tree = [
    { az: az - 6, alt: 0 },
    { az: az - 5, alt: 89 },
    { az: az + 5, alt: 89 },
    { az: az + 6, alt: 0 },
  ]
  const around = (/** @type {number} */ minutes) => ({
    start: new Date(+middle - minutes * MINUTE),
    end: new Date(+middle + minutes * MINUTE),
  })

  test('keeps both windows of a target that passes behind a tree', () => {
    const [row] = list({ trees: tree, night: around(150) }, [south])
    expect(row?.windows.map((w) => w.endsBecause)).toEqual(['trees', 'dawn'])
  })

  test('does not add two short windows together', () => {
    const night = around(75)
    const windows = clearWindows(trackTarget(south, huntsville, night.start, night.end), tree, {
      minAltDeg: 30,
      marginDeg: 2,
    })
    expect(windows).toHaveLength(2)
    expect(windows.every((w) => w.minutes < 90)).toBe(true)
    expect(windows.reduce((sum, w) => sum + w.minutes, 0)).toBeGreaterThanOrEqual(90)
    expect(list({ trees: tree, night }, [south])).toEqual([])
  })

  test('lists the longest window first', () => {
    const rows = list({ trees: tree, night: around(150) }, [south, polar])
    expect(rows.map((r) => r.target.id)).toEqual(['polar', 'south'])
  })

  test('marks a target larger than the frame as a mosaic, without hiding it', () => {
    // The f/10 frame is about 40 × 27 arcminutes.
    const sized = (/** @type {number} */ long, /** @type {number} */ short) =>
      list({}, [{ ...polar, sizeArcmin: [long, short] }])[0]?.mosaic
    expect(sized(39, 26)).toBe(false)
    expect(sized(41, 10)).toBe(true)
    expect(sized(30, 28)).toBe(true)
  })

  test('reports exactly the windows the sky engine does', () => {
    const trees = flat(25)
    const night = /** @type {import('./sky.js').Night} */ (nightOf('2027-01-08', huntsville))
    const expected = TARGETS.map((target) => ({
      id: target.id,
      windows: clearWindows(trackTarget(target, huntsville, night.start, night.end), trees, {
        minAltDeg: 30,
        marginDeg: 2,
      }),
    })).filter((r) => r.windows.some((w) => w.minutes >= 90))
    const rows = list({ trees, night }, TARGETS)
    const byId = (/** @type {{ id: string }} */ a, /** @type {{ id: string }} */ b) => a.id.localeCompare(b.id)
    expect(rows.map((r) => ({ id: r.target.id, windows: r.windows })).sort(byId)).toEqual(expected.sort(byId))
    expect(rows.length).toBeGreaterThan(0)
  })
})

describe('tonightAt', () => {
  const tonight = (/** @type {string} */ utc) => tonightAt(new Date(utc), huntsville)

  test('is still last evening until noon at the site', () => {
    expect(tonight('2027-01-09T06:00:00Z')).toBe('2027-01-08') // midnight
    expect(tonight('2027-01-09T17:59:00Z')).toBe('2027-01-08') // 11:59 AM
    expect(tonight('2027-01-09T18:00:00Z')).toBe('2027-01-09') // noon
  })
  test('goes back across a month and a year', () => {
    expect(tonight('2027-01-01T12:00:00Z')).toBe('2026-12-31')
  })
  test('follows daylight saving time', () => {
    expect(tonight('2027-03-14T16:59:00Z')).toBe('2027-03-13') // 11:59 AM CDT
    expect(tonight('2027-03-14T17:00:00Z')).toBe('2027-03-14')
    expect(tonight('2027-11-07T17:59:00Z')).toBe('2027-11-06') // 11:59 AM CST
    expect(tonight('2027-11-07T18:00:00Z')).toBe('2027-11-07')
  })
  test("uses the date at the site, not the device's or UTC's", () => {
    expect(tonightAt(new Date('2027-01-08T05:00:00Z'), { ...huntsville, tz: 'Australia/Sydney' })).toBe('2027-01-08')
  })
})

test("clockTime reads the clock at the site", () => {
  const time = new Date('2027-01-09T06:40:00Z')
  expect(clockTime(time, 'America/Chicago')).toBe('12:40 AM')
  expect(clockTime(time, 'Australia/Sydney')).toBe('5:40 PM')
})
