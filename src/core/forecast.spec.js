import { describe, expect, test } from 'vitest'
import {
  addressFor,
  ageText,
  cloudOver,
  cloudsFor,
  forgetForecast,
  inReach,
  isClear,
  loadForecast,
  placeOf,
  readForecast,
  saveForecast,
} from './forecast.js'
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
const forecast = (/** @type {Parameters<typeof answer>} */ ...made) =>
  /** @type {import('./forecast.js').Forecast} */ (readForecast(answer(...made), place, now))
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
      'https://api.open-meteo.com/v1/forecast?latitude=41.9&longitude=-87.7&hourly=cloud_cover&forecast_days=16&timeformat=unixtime&timezone=GMT',
    )
    expect(addressFor(placeOf({ lat: -0.04, lon: 180 }))).toContain('latitude=0&longitude=180&')
  })

  test('a position is rounded again for the address, whoever passes it', () => {
    expect(addressFor(chicago)).toContain('latitude=41.9&longitude=-87.6&')
  })
})

describe('reading the answer', () => {
  test('keeps the hours, where it is for and when it was fetched', () => {
    expect(readForecast(answer((_, i) => i % 101, 1), place, now)).toEqual({
      ...place,
      fetched: now,
      first,
      cloud: Array.from({ length: 24 }, (_, i) => i),
    })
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
