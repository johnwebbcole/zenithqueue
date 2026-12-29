import { describe, expect, test } from 'vitest'
import { FILTERS, RIGS } from '../data/gear.js'
import { TARGETS } from '../data/targets.js'
import { moonAllows, moonAt, moonFrom } from './moon.js'
import { altAz, clearWindows, nightOf, trackTarget } from './sky.js'
import { MARGIN_DEG, MIN_WINDOW_MINUTES, clearTargets, clockTime, targetNight, tonightAt, addDays, eveningName, isDate } from './tonight.js'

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
  clearTargets(targets, { site: huntsville, trees: [], rig, filters: FILTERS, night: nightLasting(300), ...options })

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

  test('says when a target crosses the meridian', () => {
    const [row] = list({ night: around(150) }, [south])
    expect(altAz(south, huntsville, /** @type {Date} */ (row?.crossing)).az).toBeCloseTo(180, 1)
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

  test('lists the highest score first', () => {
    // The polar target is clear for longer, but low, and too small to fit the frame well.
    const rows = list({ trees: tree, night: around(150) }, [{ ...polar, sizeArcmin: [0.5, 0.5] }, south])
    expect(rows.map((r) => r.target.id)).toEqual(['south', 'polar'])
    expect(rows[0]?.score.total).toBeGreaterThan(rows[1]?.score.total ?? 100)
  })

  test('scores only the stretches long enough to use', () => {
    const night = { start: new Date(+middle - 60 * MINUTE), end: new Date(+middle + 200 * MINUTE) }
    const [row] = list({ trees: tree, night }, [south])
    const [short, long] = row?.windows ?? []
    expect(short?.minutes).toBeLessThan(90)
    expect(row?.score.parts.clearTime).toBeCloseTo((30 * (long?.minutes ?? 0)) / 240, 9)
  })

  test('marks a target larger than the frame as a mosaic, without hiding it', () => {
    // The f/10 frame is about 40 × 27 arcminutes.
    const sized = (/** @type {number} */ long, /** @type {number} */ short) =>
      list({}, [{ ...polar, sizeArcmin: [long, short] }])[0]?.mosaic
    expect(sized(39, 26)).toBe(false)
    expect(sized(41, 10)).toBe(true)
    expect(sized(30, 28)).toBe(true)
  })

  test('reports exactly the windows the sky engine does, less the moon', () => {
    const trees = flat(25)
    // The moon is up for part of this night.
    const night = /** @type {import('./sky.js').Night} */ (nightOf('2027-01-15', huntsville))
    const limits = { minAltDeg: 30, marginDeg: 2 }
    const rows = list({ trees, night }, TARGETS)
    expect(rows.length).toBeGreaterThan(0)
    for (const target of TARGETS) {
      const row = rows.find((r) => r.target.id === target.id)
      const windows = clearWindows(trackTarget(target, huntsville, night.start, night.end), trees, limits, (time) => {
        const broadband = ['galaxy', 'cluster', 'reflection'].includes(target.type)
        const filter = FILTERS[broadband ? 1 : 2]
        return !!filter && moonAllows(filter, moonFrom(target, moonAt(huntsville, time)))
      })
      expect(row?.windows ?? 'hidden').toEqual(windows.some((w) => w.minutes >= 90) ? windows : 'hidden')
    }
  })
})

// On screen the site and tree line are reactive, so each read of them is tracked and costly.
test('reads the site and the tree line once, however many targets it looks at', () => {
  let reads = 0
  /** @template {object} T @param {T} value @returns {T} */
  const counted = (value) =>
    new Proxy(value, {
      get(target, key, receiver) {
        reads++
        return Reflect.get(target, key, receiver)
      },
    })
  const trees = Array.from({ length: 360 }, (_, az) => counted({ az, alt: 0 }))
  const count = (/** @type {number} */ targets) => {
    reads = 0
    expect(
      list({ site: counted(huntsville), trees: counted(trees) }, Array.from({ length: targets }, () => polar)),
    ).toHaveLength(targets)
    return reads
  }
  expect(count(5)).toBe(count(1))
})

describe('the moon', () => {
  // High in the sky all evening. On January 25, 2027 the moon rises at about 9 PM.
  const galaxy = { ...at('high', 60, 45) }
  const nebula = { ...galaxy, type: /** @type {const} */ ('emission') }
  const night = { start: new Date('2027-01-26T00:30:00Z'), end: new Date('2027-01-26T06:00:00Z') }
  const options = { site: huntsville, trees: [], rig, filters: FILTERS, night }

  test('ends a broadband window, and leaves a distant dual-band one alone', () => {
    const [broadband] = clearTargets([galaxy], options)
    expect(broadband?.filter.id).toBe('l-pro')
    expect(broadband?.windows.map((w) => w.endsBecause)).toEqual(['moon'])
    const [dualBand] = clearTargets([nebula], options)
    expect(dualBand?.filter.id).toBe('l-extreme')
    expect(dualBand?.windows.map((w) => w.endsBecause)).toEqual(['dawn'])
  })

  test('hides a target it leaves under 90 minutes, and says it was the moon', () => {
    const late = { ...options, night: { start: new Date('2027-01-26T03:40:00Z'), end: night.end } }
    expect(clearTargets([galaxy], late)).toEqual([])
    expect(targetNight(galaxy, late)).toMatchObject({ windows: [], moonMinutes: 140 })
    expect(targetNight(nebula, late).moonMinutes).toBe(0)
  })

  test('a wheel with nothing for the target lists no windows', () => {
    const empty = { ...options, rig: { ...rig, filters: ['dark'] } }
    expect(clearTargets([galaxy, nebula], empty)).toEqual([])
    expect(targetNight(galaxy, empty)).toMatchObject({ filter: undefined, windows: [] })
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

test('a target that has reached its goal loses the points for an unfinished project (D-43)', () => {
  const night = nightLasting(300)
  const score = (/** @type {number} */ hours) =>
    list({ night, progress: { polar: { hours, goalHours: 10 } } })[0]?.score.parts.project
  expect(score(9.9)).toBe(10)
  expect(score(10)).toBe(0)
  expect(list({ night })[0]?.score.parts.project).toBe(10)
})

describe('dates of evenings', () => {
  test.each([
    ['2027-01-08', 1, '2027-01-09'],
    ['2027-01-08', -1, '2027-01-07'],
    ['2027-01-31', 1, '2027-02-01'],
    ['2027-03-01', -1, '2027-02-28'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2027-01-01', -1, '2026-12-31'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2028-03-01', -1, '2028-02-29'],
    // The clocks in the United States change early on March 14 and November 7, 2027.
    ['2027-03-13', 1, '2027-03-14'],
    ['2027-03-14', 1, '2027-03-15'],
    ['2027-11-06', 1, '2027-11-07'],
    ['2027-11-07', 1, '2027-11-08'],
  ])('%s and %i day is %s', (date, days, expected) => {
    expect(addDays(date, days)).toBe(expected)
  })

  test.each([
    ['2027-01-08', true],
    ['2028-02-29', true],
    ['2027-02-29', false],
    ['2027-04-31', false],
    ['2027-00-10', false],
    ['2027-1-8', false],
    ['2027-01-08T00:00', false],
    ['', false],
    ['tonight', false],
    // A date field reports these while its year is being typed.
    ['0002-03-15', false],
    ['0202-03-15', false],
    ['1900-01-01', true],
    ['2199-12-31', true],
    ['2200-01-01', false],
  ])('%j is a date: %j', (text, expected) => {
    expect(isDate(text)).toBe(expected)
  })

  test('names an evening whatever the time zone of the device', () => {
    expect(eveningName('2027-01-08')).toBe('Jan 8, 2027')
  })
})

test('uses a chosen filter in place of the best, with the times its own moon rule leaves', () => {
  // The night of the full moon, which stays more than 40° from M81.
  const m81 = /** @type {import('./target.js').Target} */ (TARGETS.find(({ id }) => id === 'm81'))
  const night = /** @type {import('./sky.js').Night} */ (nightOf('2027-01-22', huntsville))
  const options = { site: huntsville, trees: [], rig, filters: FILTERS, night }
  const minutes = (/** @type {import('./sky.js').ClearWindow[]} */ windows) => windows.reduce((sum, w) => sum + w.minutes, 0)
  const best = targetNight(m81, options)
  const dual = targetNight(m81, { ...options, chosen: FILTERS[2] })
  expect([best.filter?.id, dual.filter?.id]).toEqual(['l-pro', 'l-extreme'])
  expect(minutes(best.windows)).toBeLessThan(90)
  expect(minutes(dual.windows)).toBeGreaterThan(300)
})
