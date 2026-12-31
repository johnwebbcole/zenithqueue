import { describe, expect, test } from 'vitest'
import {
  addressFor,
  ageText,
  cloudOver,
  cloudsFor,
  dropOver,
  forgetForecast,
  hazeAddressFor,
  inReach,
  isClear,
  loadForecast,
  nightDrop,
  placeOf,
  readForecast,
  saveForecast,
  skyOver,
  transparencyOf,
  withHaze,
  withSeeing,
} from './forecast.js'
import { RIGS } from '../data/gear.js'
import { shotsFor } from './frames.js'
import { nightOf } from './sky.js'

const HOUR = 3_600_000
const DAY = 24 * HOUR
// City center, as published.
const chicago = { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' }
const place = placeOf(chicago)
const first = Date.parse('2027-03-10T00:00Z')
const now = first + 15 * HOUR

/** A made-up answer in the shape the service sends. */
function answer(/** @type {(time: number, i: number) => unknown} */ cloud = () => 0, days = 16, from = first) {
  const time = Array.from({ length: days * 24 }, (_, i) => (from + i * HOUR) / 1000)
  return { latitude: 41.88, longitude: -87.64, hourly: { time, cloud_cover: time.map((t, i) => cloud(t * 1000, i)) } }
}
/** The same answer with temperatures, in °C. */
function withTemperature(/** @type {ReturnType<typeof answer>} */ made, /** @type {(time: number, i: number) => unknown} */ degrees) {
  const { time } = made.hourly
  return { ...made, hourly: { ...made.hourly, temperature_2m: time.map((t, i) => degrees(t * 1000, i)) } }
}
const forecast = (/** @type {Parameters<typeof answer>} */ ...made) =>
  /** @type {import('./forecast.js').Forecast} */ (readForecast(answer(...made), place, now))
const withTemperatureRead = () =>
  /** @type {import('./forecast.js').Forecast} */ (readForecast(withTemperature(answer(), () => 5), place, now))
const night = (/** @type {string} */ date, site = chicago) => /** @type {import('./sky.js').Night} */ (nightOf(date, site))

describe('what is sent', () => {
  test.each([
    [41.88, 41.9],
    [-87.63, -87.6],
    [0, 0],
    [-0.04, 0],
    [0.04, 0],
    [180, 180],
    [-180, -180],
    [179.96, 180],
    [-33.8688, -33.9],
  ])('%s is rounded to %s', (exact, rounded) => {
    // Object.is tells -0 from 0, which would be sent as is by some browsers.
    expect(placeOf({ lat: exact, lon: exact })).toEqual({ lat: rounded, lon: rounded })
    expect(Object.is(placeOf({ lat: exact, lon: exact }).lat, rounded)).toBe(true)
  })

  test('the address holds the rounded position and the fixed fields, and nothing else', () => {
    const site = { ...chicago, lat: 41.87654321, lon: -87.65432109, name: 'Secret yard' }
    const address = addressFor(placeOf(site))
    expect(address).toBe(
      'https://api.open-meteo.com/v1/forecast?latitude=41.9&longitude=-87.7&hourly=cloud_cover,temperature_2m&forecast_days=16&timeformat=unixtime&timezone=GMT',
    )
    expect(addressFor(placeOf({ lat: -0.04, lon: 180 }))).toContain('latitude=0&longitude=180&')
  })

  test('a position is rounded again for the address, whoever passes it', () => {
    expect(addressFor(chicago)).toContain('latitude=41.9&longitude=-87.6&')
  })
})

describe('what is sent for haze', () => {
  test('holds the rounded position and the fixed fields, and nothing else', () => {
    const site = { ...chicago, lat: 41.87654321, lon: -87.65432109, name: 'Secret yard' }
    expect(hazeAddressFor(site)).toBe(
      'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=41.9&longitude=-87.7&hourly=aerosol_optical_depth&forecast_days=7&timeformat=unixtime&timezone=GMT',
    )
  })
})

describe('reading the answer', () => {
  test('keeps the hours, where it is for and when it was fetched', () => {
    const made = withTemperature(answer((_, i) => i % 101, 1), (_, i) => (i === 3 ? null : 10 - i))
    expect(readForecast(made, place, now)).toEqual({
      ...place,
      fetched: now,
      first,
      cloud: Array.from({ length: 24 }, (_, i) => i),
      temperature: Array.from({ length: 24 }, (_, i) => (i === 3 ? null : 10 - i)),
    })
  })
  test.each([
    ['no temperatures', undefined],
    ['a wrong shape', { a: 1 }],
    ['too few', [1, 2]],
    ['temperatures as text', Array(24).fill('10')],
  ])('with %s it still gives the cloud', (_, temperature_2m) => {
    const made = answer(() => 20, 1)
    const read = readForecast({ hourly: { ...made.hourly, temperature_2m } }, place, now)
    expect(read?.cloud).toEqual(Array(24).fill(20))
    expect(read?.temperature).toEqual(Array(24).fill(null))
  })
  test.each([
    ['nothing', null],
    ['text', 'hello'],
    ['an error', { error: true, reason: 'Something is wrong' }],
    ['no hours', { hourly: { time: [], cloud_cover: [] } }],
    ['no cloud', { hourly: { time: [1, 2] } }],
    ['lists of different lengths', { hourly: { time: [0, 3600], cloud_cover: [1] } }],
    ['times as text', { hourly: { time: ['2027-03-10T00:00'], cloud_cover: [1] } }],
    ['times that skip', { hourly: { time: [0, 3600, 10800], cloud_cover: [1, 2, 3] } }],
    ['cloud as text', { hourly: { time: [0], cloud_cover: ['20'] } }],
    ['cloud over 100', { hourly: { time: [0], cloud_cover: [120] } }],
  ])('refuses %s', (_, wrong) => {
    expect(readForecast(wrong, place, now)).toBeNull()
  })

  // A service day starts at midnight GMT, which is early evening in America: a later answer no
  // longer has the start of tonight.
  test('keeps the hours before it from the last answer, so tonight isn’t lost', () => {
    const before = forecast(() => 10)
    const next = readForecast(answer(() => 50, 16, first + DAY), place, now + DAY, before)
    expect(next?.first).toBe(first)
    expect(next?.cloud.slice(0, 25)).toEqual([...Array(24).fill(10), 50])
    const warm = /** @type {import('./forecast.js').Forecast} */ (
      readForecast(withTemperature(answer(), () => 12), place, now)
    )
    const after = withTemperature(answer(() => 50, 16, first + DAY), () => 3)
    expect(readForecast(after, place, now, warm)?.temperature?.slice(0, 25)).toEqual([...Array(24).fill(12), 3])
    // One saved before temperatures were asked for has none to keep.
    const { temperature: _, ...old } = warm
    expect(readForecast(after, place, now, old)?.temperature?.slice(0, 25)).toEqual([...Array(24).fill(null), 3])
    // A long gap leaves hours missing rather than closing up.
    const late = readForecast(answer(() => 50, 1, first + 20 * DAY), place, now, before)
    expect(late?.cloud.slice(0, 25)).toEqual([...Array(24).fill(null), 50])
  })
  test('takes nothing from an answer for another place', () => {
    const elsewhere = { ...forecast(() => 10), lat: 10 }
    expect(readForecast(answer(() => 50, 1, first + DAY), place, now, elsewhere)?.first).toBe(first + DAY)
  })
})

describe('the cloud over a night', () => {
  test('averages the dark hours only, across midnight', () => {
    const { start, end } = night('2027-03-11')
    expect(cloudOver(forecast((time) => (time >= +start - HOUR / 2 && time <= +end + HOUR / 2 ? 20 : 100)), { start, end })).toBe(20)
    const midnight = Date.parse('2027-03-12T06:00Z')
    const half = cloudOver(forecast((time) => (time < midnight ? 0 : 100)), { start, end })
    expect(half).toBeGreaterThan(40)
    expect(half).toBeLessThan(60)
  })
  test('counts real hours on the night the clocks change', () => {
    const { start, end } = night('2027-03-13')
    const counted = /** @type {number[]} */ ([])
    const made = forecast((time) => (time >= +start - HOUR / 2 && time <= +end + HOUR / 2 ? (counted.push(time), 30) : 100))
    expect(cloudOver(made, { start, end })).toBe(30)
    expect(counted.length).toBe(Math.round(+end / HOUR) - Math.round(+start / HOUR) + 1)
  })
  test('a night with one hour missing has no forecast', () => {
    const { start, end } = night('2027-03-11')
    const missing = Date.parse('2027-03-12T06:00Z')
    expect(cloudOver(forecast((time) => (time === missing ? null : 10)), { start, end })).toBeNull()
  })
  test('a night that starts before the forecast or ends after it has none', () => {
    expect(cloudOver(forecast(), night('2027-03-08'))).toBeNull()
    expect(cloudOver(forecast(), night('2027-03-25'))).toBeNull()
    expect(cloudOver(forecast(), night('2027-03-24'))).toBe(0)
    expect(cloudOver(forecast(), night('2028-03-24'))).toBeNull()
  })
  test('a few minutes of dark take the nearest hour', () => {
    const start = new Date(first + 5.2 * HOUR)
    expect(cloudOver(forecast((_, i) => i % 100), { start, end: new Date(+start + 600_000) })).toBe(5)
  })

  test('30% and under is clear', () => {
    expect([0, 30, 31, 100].map(isClear)).toEqual([true, true, false, false])
  })
  test('the figure shown and the tick agree', () => {
    const { start, end } = night('2027-03-11')
    const cloud = cloudOver(forecast((_, i) => (i % 2 ? 30 : 31)), { start, end })
    expect(cloud).toBe(Math.round(Number(cloud)))
  })

  test('gives each night its cloud, null for one past the forecast, and nothing for one never dark', () => {
    expect(cloudsFor(forecast(() => 40), ['2027-03-11', '2027-04-20'], chicago)).toEqual({ '2027-03-11': 40, '2027-04-20': null })
    expect(cloudsFor(null, ['2027-03-11'], chicago)).toEqual({ '2027-03-11': null })
    expect(cloudsFor(null, ['2027-06-21'], { ...chicago, lat: 60 })).toEqual({})
  })
})

describe('the temperature drop over a night', () => {
  /** A forecast of these temperatures, an hour apart from 02:00 in Greenwich, and a night as long. */
  const cooling = (/** @type {(number | null)[]} */ ...degrees) => {
    const start = first + 26 * HOUR
    const made = withTemperature(answer(), (time) => degrees[(time - start) / HOUR] ?? null)
    return {
      forecast: /** @type {import('./forecast.js').Forecast} */ (readForecast(made, place, now)),
      night: { start: new Date(start), end: new Date(start + (degrees.length - 1) * HOUR) },
    }
  }
  const drop = (/** @type {(number | null)[]} */ ...degrees) => {
    const made = cooling(...degrees)
    return dropOver(made.forecast, made.night)
  }
  test.each([
    ['the largest fall, not first to last', [14, 12, 9, 6, 7], 8],
    ['steady', [5, 5, 5], 0],
    ['warming', [1, 3, 6], 0],
    ['from the warmest hour before the coldest', [10, 12, 5], 7],
    ['a cold hour before the warm one doesn’t count', [2, 12, 9], 3],
    ['below zero', [2, 0, -4], 6],
    ['to a tenth', [10.04, 7.7], 2.3],
    ['no more than the field takes', [40, -40], 50],
    ['one hour', [7], 0],
  ])('%s', (_, degrees, fall) => {
    expect(drop(...degrees)).toBe(fall)
  })
  test('is unknown with an hour missing, or none saved', () => {
    expect(drop(10, null, 5)).toBeNull()
    const { forecast: made, night: dark } = cooling(10, 5)
    const { temperature: _, ...old } = made
    expect(dropOver(old, dark)).toBeNull()
    expect(dropOver(made, { ...dark, end: new Date(+dark.end + HOUR) })).toBeNull()
  })
  test('from partway through the night, counts only what is to come', () => {
    const { forecast: made, night: dark } = cooling(14, 12, 9, 6, 7)
    expect(dropOver(made, { ...dark, start: new Date(+dark.start + 2 * HOUR) })).toBe(3)
  })
  // Half a degree an hour: the fall is half the hours between the first and the last.
  test.each(['2027-03-11', '2027-03-13'])('counts real hours across midnight, and when the clocks change (%s)', (date) => {
    const made = withTemperature(answer(), (time) => 40 - (time - first) / HOUR / 2)
    const read = /** @type {import('./forecast.js').Forecast} */ (readForecast(made, place, now))
    const { start, end } = night(date)
    expect(dropOver(read, { start, end })).toBeCloseTo((Math.round(+end / HOUR) - Math.round(+start / HOUR)) / 2, 5)
  })

  const known = () => {
    const { forecast: made, night: dark } = cooling(14, 12, 9, 6, 7)
    return { typed: undefined, on: true, forecast: made, night: dark, from: null, now: now + 2 * HOUR }
  }
  test('fills in from the forecast, and says how old it is', () => {
    expect(nightDrop(known())).toEqual({ dropC: 8, dropNote: 'From the forecast, fetched 2 hours ago' })
  })
  test('a typed drop wins, 0 too, and has no note', () => {
    expect(nightDrop({ ...known(), typed: 3 })).toEqual({ dropC: 3, dropNote: '' })
    expect(nightDrop({ ...known(), typed: 0 })).toEqual({ dropC: 0, dropNote: '' })
  })
  test('with no forecast for the night it is 0, and says so only when the forecast is on', () => {
    expect(nightDrop({ ...known(), forecast: null })).toEqual({ dropC: 0, dropNote: 'No forecast' })
    expect(nightDrop({ ...known(), forecast: null, on: false })).toEqual({ dropC: 0, dropNote: '' })
    expect(nightDrop({ ...known(), night: null })).toEqual({ dropC: 0, dropNote: 'No forecast' })
  })
  test('after a replan it runs from then, and never from before dusk', () => {
    const all = known()
    expect(nightDrop({ ...all, from: new Date(+all.night.start + 2 * HOUR) }).dropC).toBe(3)
    expect(nightDrop({ ...all, from: new Date(+all.night.start - 5 * HOUR) }).dropC).toBe(8)
  })
  test('counts the same frames as typing it', () => {
    const rig = /** @type {import('./gear.js').Rig} */ (RIGS[0])
    const count = (/** @type {number} */ dropC) =>
      shotsFor([{ start: new Date(first), end: new Date(first + 5 * HOUR) }], { subSec: 300, dropC, rig, setupMin: 10, overhead: 0.08 })
    expect(count(nightDrop(known()).dropC)).toEqual(count(8))
    expect(count(nightDrop(known()).dropC)[0]?.refocuses).toBe(4)
  })
})

/** A made-up haze answer in the shape the service sends. */
function hazeAnswer(/** @type {(time: number, i: number) => unknown} */ depth = () => 0.1, days = 7, from = first) {
  const time = Array.from({ length: days * 24 }, (_, i) => (from + i * HOUR) / 1000)
  return { hourly: { time, aerosol_optical_depth: time.map((t, i) => depth(t * 1000, i)) } }
}

describe('the haze', () => {
  test('is kept at the cloud’s hours, null past its own end', () => {
    const made = withHaze(forecast(), hazeAnswer((_, i) => (i === 3 ? null : i / 1000)))
    expect(made.haze).toHaveLength(made.cloud.length)
    expect(made.haze?.slice(0, 5)).toEqual([0, 0.001, 0.002, null, 0.004])
    expect(made.haze?.slice(7 * 24)).toEqual(Array(9 * 24).fill(null))
    expect(made.hazeFetched).toBe(now)
  })
  test.each([
    ['a day later', DAY],
    ['a day earlier', -DAY],
  ])('is matched by time when its answer starts %s', (_, shift) => {
    const depth = (/** @type {number} */ time) => (time - first + 2 * DAY) / DAY
    const made = withHaze(forecast(), hazeAnswer(depth, 7, first + shift))
    const at = (/** @type {number} */ hour) => made.haze?.[hour]
    expect(at(30)).toBeCloseTo(depth(first + 30 * HOUR), 10)
    expect(at(0)).toBe(shift > 0 ? null : depth(first))
  })
  test('keeps the last day of the haze before', () => {
    const before = withHaze(forecast(), hazeAnswer(() => 0.2))
    const weather = readForecast(answer(() => 50, 16, first + DAY), place, now + DAY, before)
    const next = withHaze(/** @type {import('./forecast.js').Forecast} */ (weather), hazeAnswer(() => 0.4, 7, first + DAY), before)
    expect(next.haze?.slice(0, 25)).toEqual([...Array(24).fill(0.2), 0.4])
    expect(next.hazeFetched).toBe(now + DAY)
  })
  test('takes nothing from another place', () => {
    const before = { ...withHaze(forecast(), hazeAnswer()), lat: 10 }
    expect(withHaze(forecast(), null, before).haze).toEqual(Array(16 * 24).fill(null))
  })
  test.each([
    ['nothing', null],
    ['an error', { error: true }],
    ['a negative depth', hazeAnswer((_, i) => (i === 5 ? -0.1 : 0.1))],
    ['depths as text', hazeAnswer(() => '0.1')],
    ['lists of different lengths', { hourly: { time: [first / 1000], aerosol_optical_depth: [0.1, 0.2] } }],
    ['no depths', { hourly: { time: [first / 1000] } }],
    ['times that skip', { hourly: { time: [0, 7200], aerosol_optical_depth: [0.1, 0.1] } }],
  ])('with %s it leaves the cloud, and the haze fetched before with its age', (_, wrong) => {
    const none = withHaze(forecast(() => 40), wrong)
    expect(none.cloud[0]).toBe(40)
    expect(none.haze).toEqual(Array(16 * 24).fill(null))
    expect(none.hazeFetched).toBeUndefined()
    const before = withHaze(forecast(), hazeAnswer(() => 0.2))
    const later = { ...forecast(), fetched: now + 2 * HOUR }
    const kept = withHaze(later, wrong, before)
    expect(kept.haze?.[0]).toBe(0.2)
    expect(kept.hazeFetched).toBe(now)
  })
})

describe('transparency', () => {
  test.each([
    [0, 89],
    [0.1, 80],
    [0.5, 54],
  ])('haze of %s lets %s%% through', (depth, percent) => {
    expect(Math.abs(transparencyOf(depth).percent - percent)).toBeLessThanOrEqual(1)
  })
  test.each([
    [0, 'good'],
    [0.1565, 'good'],
    [0.1566, 'fair'],
    [0.3406, 'fair'],
    [0.3408, 'poor'],
    [4, 'poor'],
  ])('haze of %s is %s', (depth, band) => {
    expect(transparencyOf(depth).band).toBe(band)
  })
})

describe('the rows under a chart', () => {
  /** @typedef {import('./forecast.js').Forecast} Forecast */
  const dark = (/** @type {string} */ from, /** @type {string} */ to) => ({ start: new Date(from), end: new Date(to) })
  /** Dark from 02:10 to 05:40 in Greenwich: hours 2 to 6, the first and last cut. */
  const short = dark('2027-03-11T02:10Z', '2027-03-11T05:40Z')
  const made = withHaze(forecast((_, i) => i % 24), hazeAnswer())
  const rows = (/** @type {Forecast} */ held, /** @type {import('./sky.js').Night} */ over = short, at = now) => {
    const { rows, note } = skyOver(held, over, at)
    const [cloud, transparency] = rows
    if (!cloud || !transparency) throw new Error('Two rows')
    return { cloud, transparency, note, labels: rows.map(({ label }) => label) }
  }

  test('are cloud and transparency, a cell for each hour', () => {
    const { labels, cloud, transparency } = rows(made)
    expect(labels).toEqual(['Cloud', 'Transparency'])
    expect(cloud.cells.map(({ text }) => text)).toEqual(['2', '3', '4', '5', '6'])
    expect(transparency.cells.map(({ text }) => text)).toEqual(Array(5).fill('80'))
    expect(cloud.summary).toBe('2 to 6%')
    expect(transparency.summary).toBe('good, 80%')
  })
  test('each hour runs half an hour either side, cut at dark and dawn', () => {
    const { cells } = rows(made).cloud
    const minutes = cells.map(({ from, to }) => [from, to].map((share) => Math.round(share * 210)))
    expect(minutes).toEqual([[0, 20], [20, 80], [80, 140], [140, 200], [200, 210]])
  })
  test('a night from half past to half past has no cell of no width', () => {
    const { cells } = rows(made, dark('2027-03-11T02:30Z', '2027-03-11T04:30Z')).cloud
    expect(cells.map(({ from, to, text }) => [from, to, text])).toEqual([[0, 0.5, '3'], [0.5, 1, '4']])
  })
  test('a few minutes of dark are one cell', () => {
    const { cells } = rows(made, dark('2027-03-11T02:10Z', '2027-03-11T02:20Z')).cloud
    expect(cells.map(({ from, to, text }) => [from, to, text])).toEqual([[0, 1, '2']])
  })
  test.each(['2027-03-11', '2027-03-13'])('cover the whole night in real hours, also when the clocks change (%s)', (date) => {
    const { start, end } = night(date)
    const { cells } = rows(made, { start, end }).cloud
    expect(cells[0]?.from).toBe(0)
    expect(cells.at(-1)?.to).toBe(1)
    cells.slice(1).forEach(({ from }, i) => expect(from).toBeCloseTo(cells[i]?.to ?? -1, 10))
    const hour = HOUR / (+end - +start)
    for (const { from, to } of cells.slice(1, -1)) expect(to - from).toBeCloseTo(hour, 10)
  })
  test('cloud is clear to 30%, some to 70% and cloudy above', () => {
    const bands = [0, 30, 31, 70, 71, 100].map((cloud) => rows(forecast(() => cloud)).cloud.cells[0]?.band)
    expect(bands).toEqual(['good', 'good', 'fair', 'fair', 'poor', 'poor'])
  })
  test('one value is said once, and mixed bands from best to worst', () => {
    expect(rows(forecast(() => 20)).cloud.summary).toBe('20%')
    const mixed = withHaze(forecast(), hazeAnswer((_, i) => (i % 2 ? 0 : 0.5)))
    expect(rows(mixed).transparency.summary).toBe('good to poor, 54 to 89%')
  })
  test('a missing hour is an empty cell, and the words say so', () => {
    const gap = Date.parse('2027-03-11T04:00Z')
    const { cloud } = rows(forecast((time) => (time === gap ? null : 10)))
    expect(cloud.cells.map(({ text, band }) => [text, band])).toEqual([
      ['10', 'good'], ['10', 'good'], ['', null], ['10', 'good'], ['10', 'good'],
    ])
    expect(cloud.summary).toBe('10%, no forecast for part of the night')
  })
  test('a night 8 days off has cloud, and says haze doesn’t reach it', () => {
    const { cloud, transparency } = rows(made, night('2027-03-18'))
    expect(cloud.cells.length).toBeGreaterThan(5)
    expect(transparency).toMatchObject({ cells: [], summary: 'No forecast: haze ends about 5 days after it is fetched' })
  })
  test('says why there is none', () => {
    expect(rows(made, night('2027-04-20')).cloud.summary).toBe('No forecast: it ends 16 days after it is fetched')
    expect(rows(made, night('2027-03-01')).cloud.summary).toBe('No forecast: the one fetched starts after this night')
    expect(rows(made, night('2027-03-01')).transparency.summary).toBe('No forecast: the one fetched starts after this night')
    // Saved before haze was asked for, or its request failed.
    for (const held of [forecast(), withHaze(forecast(), null)]) {
      expect(rows(held).transparency).toMatchObject({ cells: [], summary: 'No forecast: no haze has been fetched yet' })
      expect(rows(held).cloud.cells).toHaveLength(5)
    }
    const hole = withHaze(forecast(), hazeAnswer((time) => (time < +short.end + HOUR ? null : 0.1)))
    expect(rows(hole).transparency.summary).toBe('No forecast: this night is missing from it')
  })
  test('the note gives the age, and the haze’s own when it is older', () => {
    expect(rows(made, short, now + 3 * HOUR).note).toBe('Forecast fetched 3 hours ago.')
    const later = withHaze({ ...forecast(), fetched: now + 2 * HOUR }, null, made)
    expect(rows(later, short, now + 3 * HOUR).note).toBe('Forecast fetched 1 hour ago, and its haze 3 hours ago.')
  })
})

test('seeing goes under the other rows with its own age, or by itself', () => {
  const row = { label: 'Seeing', cells: [], summary: 'made up' }
  const other = { ...row, label: 'Cloud' }
  const sky = { rows: [other], note: 'Forecast fetched 1 hour ago.' }
  expect(withSeeing(sky, row, now - 5 * HOUR, now)).toEqual({
    rows: [other, row],
    note: 'Forecast fetched 1 hour ago. Seeing fetched 5 hours ago.',
  })
  expect(withSeeing(sky, row, null, now).note).toBe('Forecast fetched 1 hour ago.')
  expect(withSeeing(null, row, now, now)).toEqual({ rows: [row], note: 'Seeing fetched just now.' })
  expect(withSeeing(null, row, null, now)).toEqual({ rows: [row], note: '' })
})

test('asks only for nights the forecast can reach', () => {
  const at = Date.parse('2027-01-05T18:00Z')
  expect(inReach(['2027-01-05', '2027-01-09'], at)).toBe(true)
  expect(inReach(['2027-01-04', '2027-01-05'], at)).toBe(true)
  expect(inReach(['2027-01-20', '2027-01-30'], at)).toBe(true)
  expect(inReach(['2027-01-22', '2027-01-30'], at)).toBe(false)
  expect(inReach(['2026-12-20', '2026-12-25'], at)).toBe(false)
  expect(inReach([], at)).toBe(false)
})

test.each([
  [-5000, 'just now'],
  [59_000, 'just now'],
  [60_000, '1 minute ago'],
  [59 * 60_000, '59 minutes ago'],
  [HOUR, '1 hour ago'],
  [47 * HOUR, '47 hours ago'],
  [2 * DAY, '2 days ago'],
])('%s ms old reads %s', (age, words) => {
  expect(ageText(first, first + age)).toBe(words)
})

describe('kept on the device', () => {
  function store(/** @type {Record<string, string>} */ items = {}) {
    return {
      items,
      getItem: (/** @type {string} */ key) => items[key] ?? null,
      setItem: (/** @type {string} */ key, /** @type {string} */ value) => void (items[key] = value),
      removeItem: (/** @type {string} */ key) => void delete items[key],
    }
  }
  test('comes back the same, and is gone once forgotten', () => {
    const device = store()
    const made = forecast((_, i) => (i === 5 ? null : i % 100))
    saveForecast(device, made)
    expect(loadForecast(device)).toEqual(made)
    forgetForecast(device)
    expect(device.items).toEqual({})
    expect(loadForecast(device)).toBeNull()
  })
  test('one saved before temperatures were asked for, or with damaged ones, keeps its cloud', () => {
    const { temperature: _, ...old } = forecast(() => 10)
    for (const temperature of [undefined, 'x', [1, 2], old.cloud.map(() => 'warm')]) {
      const saved = JSON.stringify({ ...old, temperature })
      expect(loadForecast(store({ 'zenithqueue.forecast': saved }))).toEqual(old)
    }
  })
  test('haze comes back too, and one without it or with damaged haze keeps the rest', () => {
    const device = store()
    const made = withHaze(withTemperatureRead(), hazeAnswer())
    saveForecast(device, made)
    expect(loadForecast(device)).toEqual(made)
    const { haze: _, hazeFetched: __, ...old } = made
    for (const haze of [undefined, 'x', [1, 2], made.cloud.map(() => -1)]) {
      const saved = JSON.stringify({ ...made, haze })
      expect(loadForecast(store({ 'zenithqueue.forecast': saved }))).toEqual(old)
    }
  })
  test.each(['', 'null', '[]', '{"lat":1}', '{"lat":1,"lon":1,"fetched":1,"first":0,"cloud":["x"]}'])('ignores damaged %s', (text) => {
    expect(loadForecast(store({ 'zenithqueue.forecast': text }))).toBeNull()
  })
  test('a device with no room, or that refuses, is no error', () => {
    const refuse = () => {
      throw new Error('no')
    }
    const device = { getItem: refuse, setItem: refuse, removeItem: refuse }
    expect(loadForecast(device)).toBeNull()
    expect(() => saveForecast(device, forecast())).not.toThrow()
    expect(() => forgetForecast(device)).not.toThrow()
  })
})
