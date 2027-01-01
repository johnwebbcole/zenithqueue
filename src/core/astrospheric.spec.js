import { beforeEach, describe, expect, test } from 'vitest'
import {
  bodyFor,
  forgetAstrospheric,
  forgetKey,
  isAskDue,
  loadAstrospheric,
  loadKey,
  reaches,
  readAstrospheric,
  saveAstrospheric,
  saveKey,
  transparencyRow,
  withAnswer,
} from './astrospheric.js'

const HOUR = 3_600_000
const now = Date.parse('2027-01-05T18:20Z')
const first = Date.parse('2027-01-05T18:00Z')
const chicago = { lat: 41.9, lon: -87.6 }
/** Made up, and plainly so. */
const KEY = 'MADE-UP-KEY-not-real'
/** Dark for these many hours, from midnight in Greenwich on the 6th. */
const dark = (/** @type {number} */ hours, day = 0) => {
  const from = Date.parse('2027-01-06T00:00Z') + day * 24 * HOUR
  return { start: new Date(from), end: new Date(from + (hours - 1) * HOUR) }
}

const cell = (/** @type {unknown} */ ActualValue) => ({ ValueColor: '#123456', ActualValue })
const entry = (/** @type {number} */ i, more = {}) => ({
  UTCForecastHour: new Date(first + i * HOUR).toISOString().replace('.000', ''),
  HourOffset: i,
  Cloud: cell(12.345678),
  Transparency: cell(8),
  Seeing: cell(3),
  ...more,
})
const answer = (/** @type {object[]} */ HourlyForecast = [entry(0), entry(1)], more = {}) => ({
  ModelTime: '2027010512',
  APICreditCostOfCall: 65,
  APICreditsRemaining: 96500,
  HourlyForecast,
  ...more,
})
const read = (/** @type {unknown} */ body, status = 200) => readAstrospheric(status, body, KEY)

describe('what is sent', () => {
  test('only the key, the rounded position and the three variables', () => {
    expect(bodyFor({ lat: 41.8781, lon: -87.6298 }, KEY)).toEqual({
      APIKey: KEY,
      Latitude: 41.9,
      Longitude: -87.6,
      Variables: ['Cloud', 'Transparency', 'Seeing'],
    })
  })
})

describe('reading an answer', () => {
  test('keeps each hour by its own time, rounded, and the credits left', () => {
    expect(read(answer())).toEqual({
      hours: { [first]: [12, 8, 3], [first + HOUR]: [12, 8, 3] },
      credits: 96500,
    })
  })
  test('goes by the hour named, not by position or offset', () => {
    const { hours } = /** @type {any} */ (read(answer([entry(5, { HourOffset: 0, Seeing: cell(5) }), entry(2)])))
    expect(hours[first + 5 * HOUR][2]).toBe(5)
    expect(hours[first + 2 * HOUR][2]).toBe(3)
    expect(Object.keys(hours)).toHaveLength(2)
  })
  test.each(['2027-01-05T18:00:00Z', '2027-01-05T18:00:00', '2027-01-05T18:00:00.000Z', '2027-01-05 18:00', '2027010518', '2027_01_05_18'])(
    'reads %s as an hour in universal time',
    (UTCForecastHour) => {
      expect(read(answer([entry(0, { UTCForecastHour })]))).toMatchObject({ hours: { [first]: [12, 8, 3] } })
    },
  )
  test('a missing value is null, as a whole variable or as one hour of it', () => {
    expect(read(answer([entry(0, { Seeing: null, Transparency: cell(null) })]))).toMatchObject({ hours: { [first]: [12, null, null] } })
  })
  test('with no count of credits, says none', () => {
    expect(read(answer([entry(0)], { APICreditsRemaining: undefined }))).toEqual({ hours: { [first]: [12, 8, 3] } })
  })
  test.each([
    ['nothing', null],
    ['text', 'Hello'],
    ['a list', []],
    ['no hours', answer([])],
    ['each variable as its own list, as its page shows', { Cloud: [{ Value: cell(12), HourOffset: 0, UTCForecastHour: '2027-01-05T18:00:00Z' }] }],
    ['an hour with a part', answer([entry(0, { UTCForecastHour: '2027-01-05T18:30:00Z' })])],
    ['a time in another zone', answer([entry(0, { UTCForecastHour: '2027-01-05T18:00:00-06:00' })])],
    ['a month that isn’t one', answer([entry(0, { UTCForecastHour: '2027-13-05T18:00:00Z' })])],
    ['no time', answer([entry(0, { UTCForecastHour: undefined })])],
    ['a variable left out', answer([entry(0, { Seeing: undefined })])],
    ['cloud over 100', answer([entry(0, { Cloud: cell(140) })])],
    ['seeing off its scale', answer([entry(0, { Seeing: cell(6) })])],
    ['transparency below 0', answer([entry(0, { Transparency: cell(-1) })])],
    ['a value in text', answer([entry(0, { Cloud: cell('12') })])],
    ['a null hour', answer(/** @type {any} */ ([null]))],
  ])('refuses %s', (_, body) => {
    expect(read(body)).toMatchObject({ failure: 'answer' })
  })
  test.each([
    ['a key it doesn’t know', 403, { ErrorInfo: 'Invalid API key.' }, 'refused', 'Invalid API key.'],
    ['no credits', 403, { ErrorInfo: 'Monthly credit cap exceeded.' }, 'credits', 'Monthly credit cap exceeded.'],
    ['a block that isn’t the API’s, so nothing about the key', 403, '<html>Blocked</html>', 'answer', ''],
    ['too many requests', 429, 'Too many requests', 'busy', ''],
    ['a bad request', 400, { ErrorInfo: 'Latitude must be -90..90.' }, 'answer', 'Latitude must be -90..90.'],
    ['a broken server', 500, '', 'answer', ''],
    ['outside its area', 200, 'No Data', 'outside', ''],
    ['outside its area, as an error', 400, { ErrorInfo: 'No Data' }, 'outside', 'No Data'],
  ])('%s', (_, status, body, failure, say) => {
    expect(read(body, status)).toEqual({ failure, say })
  })
  test('what it says is one short line, and dropped if it repeats the key', () => {
    expect(read({ ErrorInfo: ` a\n b ${'x'.repeat(500)}` }, 403)).toMatchObject({ say: expect.stringMatching(/^a b x{190,200}…$/) })
    expect(read({ ErrorInfo: `Unknown key ${KEY.toLowerCase()}` }, 403)).toEqual({ failure: 'refused', say: '' })
  })
})

describe('when to ask', () => {
  const held = { ...chicago, hours: {}, tried: now }
  test('a night is in reach when its last hour is, and it isn’t over', () => {
    expect(reaches(dark(12), now)).toBe(true)
    expect(reaches(dark(12, 2), now)).toBe(true)
    expect(reaches(dark(12, 3), now)).toBe(false)
    expect(reaches(dark(12, -1), now)).toBe(false)
  })
  test('at first, and then once an hour however it went', () => {
    expect(isAskDue(null, now)).toBe(true)
    for (const failure of /** @type {const} */ ([undefined, 'connection', 'answer', 'busy', 'credits'])) {
      const last = { ...held, ...(failure && { failure }) }
      expect(isAskDue(last, now + HOUR - 1)).toBe(false)
      expect(isAskDue(last, now + HOUR)).toBe(true)
    }
  })
  test('outside its area, once a day', () => {
    expect(isAskDue({ ...held, failure: 'outside' }, now + 24 * HOUR - 1)).toBe(false)
    expect(isAskDue({ ...held, failure: 'outside' }, now + 24 * HOUR)).toBe(true)
  })
  test('the person can ask sooner only where it could help', () => {
    const can = (/** @type {any} */ failure) => isAskDue({ ...held, failure }, now + 1, true)
    expect([can('connection'), can('answer')]).toEqual([true, true])
    expect([can(undefined), can('busy'), can('credits'), can('outside')]).toEqual([false, false, false, false])
  })
  test('a time still to come means the clock was wrong', () => {
    expect(isAskDue({ ...held, tried: now + 1 }, now)).toBe(true)
  })
})

test('a new answer keeps the hours before it for a day, and replaces the rest', () => {
  const old = { ...chicago, tried: 1, failure: /** @type {const} */ ('busy'), hours: { [now - 25 * HOUR]: [1, 1, 1], [first - HOUR]: [2, 2, 2], [first]: [3, 3, 3] } }
  expect(withAnswer(/** @type {any} */ (old), { hours: { [first]: [4, 4, 4] }, credits: 7 }, now)).toEqual({
    ...chicago,
    tried: now,
    fetched: now,
    credits: 7,
    hours: { [first - HOUR]: [2, 2, 2], [first]: [4, 4, 4] },
  })
})

describe('the transparency row', () => {
  const night = dark(4)
  const row = (/** @type {(number | null)[]} */ ...values) =>
    transparencyRow(night, (time) => values[(time - +night.start) / HOUR] ?? null)
  test.each([
    [0, 'excellent', 'good'], [5, 'excellent', 'good'],
    [6, 'above average', 'good'], [9, 'above average', 'good'],
    [10, 'average', 'fair'], [13, 'average', 'fair'],
    [14, 'below average', 'poor'], [23, 'below average', 'poor'],
    [24, 'poor', 'poor'], [27, 'poor', 'poor'],
  ])('%i is %s', (value, words, band) => {
    const { cells, summary } = row(value, value, value, value)
    expect(summary).toBe(`${words}, ${value}`)
    expect(cells[0]).toMatchObject({ text: `${value}`, band })
  })
  test('the words come first, from the best, and it is never a percent', () => {
    expect(row(12, 5, 25, 7).summary).toBe('excellent to poor, 5 to 25')
    expect(JSON.stringify(row(12, 5, 25, 7))).not.toContain('%')
  })
  test('above 27 is cloudy, not a transparency', () => {
    const { cells, summary } = row(28, 8, 8, 29)
    expect(cells[0]).toMatchObject({ text: '', band: 'cloudy' })
    expect(summary).toBe('above average, 8, cloudy for part of the night')
    expect(row(28, 28, 29, 40).summary).toBe('cloudy, so there is no transparency to give')
  })
  test('an hour with none is an empty cell, and the words say so', () => {
    expect(row(null, 8, 8, 8).cells[0]).toMatchObject({ text: '', band: null })
    expect(row(null, 8, 8, 8).summary).toBe('above average, 8, no forecast for part of the night')
  })
})

describe('what is saved', () => {
  /** @type {Record<string, string>} */
  let items
  const store = {
    getItem: (/** @type {string} */ key) => items[key] ?? null,
    setItem: (/** @type {string} */ key, /** @type {string} */ value) => void (items[key] = value),
    removeItem: (/** @type {string} */ key) => void delete items[key],
  }
  const full = { getItem: () => null, setItem: () => { throw new Error('full') }, removeItem: () => { throw new Error('no') } }
  beforeEach(() => void (items = {}))

  test('the key has a place of its own, and removing it leaves nothing', () => {
    expect(loadKey(store)).toBeNull()
    expect(saveKey(store, { key: KEY })).toBe(true)
    expect(Object.keys(items)).toEqual(['zenithqueue.astrospheric-key'])
    expect(loadKey(store)).toEqual({ key: KEY })
    saveKey(store, { key: KEY, refused: true })
    expect(loadKey(store)).toEqual({ key: KEY, refused: true })
    forgetKey(store)
    expect(items).toEqual({})
  })
  test('a store that refuses says so, and never throws', () => {
    expect(saveKey(full, { key: KEY })).toBe(false)
    expect(() => forgetKey(full)).not.toThrow()
    expect(() => forgetAstrospheric(full)).not.toThrow()
    expect(() => saveAstrospheric(full, { ...chicago, tried: 1, hours: {} })).not.toThrow()
  })
  test.each(['', '{', '{}', '{"key":""}', '{"key":5}', '[]'])('a damaged key (%s) is none', (saved) => {
    items['zenithqueue.astrospheric-key'] = saved
    expect(loadKey(store)).toBeNull()
  })
  test('the forecast comes back as it was, apart from the key', () => {
    const held = { ...chicago, tried: 2, fetched: 1, credits: 5, failure: /** @type {const} */ ('busy'), hours: { [first]: /** @type {[number, null, number]} */ ([1, null, 3]) } }
    saveAstrospheric(store, held)
    expect(Object.keys(items)).toEqual(['zenithqueue.astrospheric'])
    expect(loadAstrospheric(store)).toEqual(held)
    forgetAstrospheric(store)
    expect(loadAstrospheric(store)).toBeNull()
  })
  test('damaged hours are left out, and a damaged rest is none', () => {
    items['zenithqueue.astrospheric'] = JSON.stringify({ ...chicago, tried: 2, failure: 'odd', hours: { x: [1, 1, 1], 1: [1, 1], 2: [1, 1, 9], 3: null, 4: [1, 2, 3] } })
    expect(loadAstrospheric(store)).toEqual({ ...chicago, tried: 2, hours: { 4: [1, 2, 3] } })
    for (const bad of ['{', 'null', '{"lat":1}', JSON.stringify({ ...chicago, tried: 1, hours: null })]) {
      items['zenithqueue.astrospheric'] = bad
      expect(loadAstrospheric(store)).toBeNull()
    }
  })
})
