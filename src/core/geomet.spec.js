import { describe, expect, test } from 'vitest'
import { dueHours, forgetSeeing, loadSeeing, noSeeing, readSeeing, restHours, saveSeeing, seeingAddressFor, seeingOver, withHour } from './geomet.js'
import { SEEING_NONE } from './seeing.js'
import { nightOf } from './sky.js'

const HOUR = 3_600_000
// City center, as published.
const chicago = { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' }
const place = { lat: 41.9, lon: -87.6 }
const at = Date.parse('2027-01-01T04:00Z')
const run = Date.parse('2026-12-31T18:00Z')
const night = (/** @type {string} */ date) => /** @type {import('./sky.js').Night} */ (nightOf(date, chicago))
const iso = (/** @type {number[]} */ times) => times.map((time) => new Date(time).toISOString().slice(0, 13))

/** The service's answer of 2026-12-31 for downtown Chicago, with what a spec changes. */
const answer = (/** @type {Record<string, unknown>} */ properties = {}) => ({
  type: 'FeatureCollection',
  layer: 'RDPS_10km_SeeingIndex',
  features: [
    {
      type: 'Feature',
      id: 'RDPS_10km_SeeingIndex(-87.561019,41.898427)',
      geometry: { type: 'Point', coordinates: [-87.561, 41.8984] },
      properties: {
        value: 2,
        class: 'Poor seeing',
        title_en: 'RDPS - Seeing index',
        title_fr: 'SRPD - Indice de scintillation',
        time: '2027-01-01T04:00:00Z',
        dim_reference_time: '2026-12-31T18:00:00Z',
        ...properties,
      },
    },
  ],
})

describe('what is sent', () => {
  test('is the rounded position, the hour and fixed fields, and nothing else', () => {
    const site = { ...chicago, lat: 41.87654321, lon: -87.65432109, name: 'Secret yard' }
    const url = new URL(seeingAddressFor(site, at))
    expect(url.origin + url.pathname).toBe('https://geo.weather.gc.ca/geomet')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      service: 'WMS',
      version: '1.3.0',
      request: 'GetFeatureInfo',
      layers: 'RDPS_10km_SeeingIndex',
      query_layers: 'RDPS_10km_SeeingIndex',
      styles: '',
      crs: 'EPSG:4326',
      bbox: '41.8,-87.8,42.0,-87.6',
      width: '3',
      height: '3',
      i: '1',
      j: '1',
      info_format: 'application/json',
      time: '2027-01-01T04:00:00Z',
    })
  })
  test.each([
    [0, 0, '-0.1,-0.1,0.1,0.1'],
    [-0.04, 0.04, '-0.1,-0.1,0.1,0.1'],
    [0.1, -0.1, '0.0,-0.2,0.2,0.0'],
    [-33.8688, 151.2093, '-34.0,151.1,-33.8,151.3'],
    [51.96, 179.96, '51.9,179.9,52.1,180.1'],
    [51.96, -179.96, '51.9,-180.1,52.1,-179.9'],
  ])('%s, %s is a box in whole tenths, centered on the rounded position', (lat, lon, bbox) => {
    expect(new URL(seeingAddressFor({ lat, lon }, at)).searchParams.get('bbox')).toBe(bbox)
  })
})

describe('reading an answer', () => {
  test.each([0, 1, 2, 3, 4, 5])('gives the value %s and the model’s start', (value) => {
    expect(readSeeing(answer({ value }), at)).toEqual({ value, run })
  })
  test('{} means outside the area', () => {
    expect(readSeeing({}, at)).toBe('outside')
  })
  test.each([
    ['null', answer({ value: null })],
    ['6', answer({ value: 6 })],
    ['text', answer({ value: '2' })],
    ['a fraction', answer({ value: 2.5 })],
    ['another hour', answer({ time: '2027-01-01T05:00:00Z' })],
    ['no model start', answer({ dim_reference_time: undefined })],
    ['nothing', null],
    ['a list', []],
    ['no features', { type: 'FeatureCollection', features: [] }],
  ])('refuses %s', (_, wrong) => {
    expect(readSeeing(wrong, at)).toBeNull()
  })
})

describe('the hours to ask for', () => {
  const none = noSeeing(place)
  const noon = Date.parse('2027-01-01T18:00Z')

  test('are the dark hours of the night, across midnight', () => {
    // Dark from 6:06 PM to 5:39 AM in Chicago.
    const hours = iso(dueHours(night('2027-01-01'), none, noon))
    expect(hours[0]).toBe('2027-01-02T00')
    expect(hours.at(-1)).toBe('2027-01-02T12')
    expect(hours).toHaveLength(13)
  })
  test('are real hours when the clocks change', () => {
    const { start, end } = night('2027-03-13')
    const hours = dueHours({ start, end }, none, +start - 6 * HOUR)
    expect(hours).toHaveLength(Math.round(+end / HOUR) - Math.round(+start / HOUR) + 1)
    hours.slice(1).forEach((hour, i) => expect(hour - (hours[i] ?? 0)).toBe(HOUR))
  })
  test('are none for a night out of reach or over, and only those in reach of one partly so', () => {
    expect(dueHours(night('2027-01-05'), none, noon)).toEqual([])
    expect(dueHours(night('2026-12-30'), none, noon)).toEqual([])
    // The run of 12:00 is surely out by 18:00, and ends 84 hours on, at 00:00 on the 5th.
    expect(iso(dueHours(night('2027-01-04'), none, noon))).toEqual(['2027-01-05T00'])
  })
  test('leave out hours already over, which the model may no longer have', () => {
    const later = Date.parse('2027-01-02T05:40Z')
    expect(iso(dueHours(night('2027-01-01'), none, later))[0]).toBe('2027-01-02T06')
    // Once an answer names the model's start, those since then are worth asking for too.
    const start = Date.parse('2027-01-02T00:00Z')
    const known = withHour(none, Date.parse('2027-01-02T06:00Z'), { value: 2, run: start }, later)
    const rest = iso(restHours(night('2027-01-01'), known, later))
    expect(rest.toSorted()[0]).toBe('2027-01-02T01')
    // Those to come go first.
    expect(rest[0]).toBe('2027-01-02T07')
    expect(rest.at(-1)).toBe('2027-01-02T05')
    // They never set off a request by themselves.
    const full = restHours(night('2027-01-01'), known, later)
      .filter((hour) => hour > later)
      .reduce((held, hour) => withHour(held, hour, { value: 2, run: start }, later), known)
    expect(dueHours(night('2027-01-01'), full, later)).toEqual([])
  })
  test('go to the end of the run once it is known, and no further', () => {
    const early = withHour(none, Date.parse('2027-01-05T00:00Z'), { value: 2, run: noon }, noon)
    expect(iso(restHours(night('2027-01-04'), early, noon)).at(-1)).toBe('2027-01-05T06')
    // A run later than usual to be replaced ends sooner than reckoned.
    const late = withHour(none, Date.parse('2027-01-02T00:00Z'), { value: 2, run: noon - 24 * HOUR }, noon)
    expect(dueHours(night('2027-01-04'), late, noon)).toEqual([])
  })
  test('leave out what came within 6 hours', () => {
    const all = dueHours(night('2027-01-01'), none, noon)
    const held = all.slice(0, 5).reduce((so, hour) => withHour(so, hour, { value: 2, run: noon - 6 * HOUR }, noon), none)
    expect(dueHours(night('2027-01-01'), held, noon + 6 * HOUR - 1)).toEqual(all.slice(5).filter((hour) => hour + HOUR / 2 > noon + 6 * HOUR - 1))
    const done = all.reduce((so, hour) => withHour(so, hour, { value: 2, run: noon - 6 * HOUR }, noon), none)
    expect(dueHours(night('2027-01-01'), done, noon + 6 * HOUR - 1)).toEqual([])
    expect(dueHours(night('2027-01-01'), done, noon + 6 * HOUR).length).toBeGreaterThan(0)
    // A time still to come means the device's clock was wrong.
    expect(dueHours(night('2027-01-01'), done, noon - 1)).toEqual(all)
  })
  test('are none for 6 hours once the site is outside the area', () => {
    const outside = { ...none, outside: noon }
    expect(dueHours(night('2027-01-01'), outside, noon + 6 * HOUR - 1)).toEqual([])
    expect(dueHours(night('2027-01-02'), outside, noon + 6 * HOUR).length).toBeGreaterThan(0)
  })
})

test('an hour kept replaces the last for it, clears “outside”, and drops those a day old', () => {
  const later = at + 30 * HOUR
  const first = withHour({ ...noSeeing(place), outside: at }, at, { value: 2, run }, at)
  expect(first).toEqual({ ...place, run, hours: { [at]: { value: 2, fetched: at } } })
  expect(withHour(first, at, { value: 4, run }, at + 1).hours[at]).toEqual({ value: 4, fetched: at + 1 })
  expect(Object.keys(withHour(first, later, { value: 3, run }, later).hours)).toEqual([`${later}`])
})

describe('kept on the device', () => {
  const store = (/** @type {Record<string, string>} */ items = {}) => ({
    items,
    getItem: (/** @type {string} */ key) => items[key] ?? null,
    setItem: (/** @type {string} */ key, /** @type {string} */ value) => void (items[key] = value),
    removeItem: (/** @type {string} */ key) => void delete items[key],
  })
  const held = withHour(noSeeing(place), at, { value: 0, run }, at)

  test('comes back the same, and is gone once forgotten', () => {
    for (const kept of [held, { ...noSeeing(place), outside: at }]) {
      const device = store()
      saveSeeing(device, kept)
      expect(loadSeeing(device)).toEqual(kept)
      forgetSeeing(device)
      expect(device.items).toEqual({})
    }
  })
  test('damaged hours are left out, and damaged data is none', () => {
    const load = (/** @type {unknown} */ value) => loadSeeing(store({ 'zenithqueue.seeing': JSON.stringify(value) }))
    const good = held.hours[at]
    expect(load({ ...held, hours: { [at]: good, x: good, [at + HOUR]: { value: 6, fetched: at }, [at + 2 * HOUR]: null } })).toEqual(held)
    for (const wrong of [null, [], { lat: 1 }, { ...place, hours: null }, { ...place, hours: 'x' }]) expect(load(wrong)).toBeNull()
    expect(loadSeeing(store({ 'zenithqueue.seeing': '{' }))).toBeNull()
  })
  test('a device that refuses is no error', () => {
    const refuse = () => {
      throw new Error('no')
    }
    const device = { getItem: refuse, setItem: refuse, removeItem: refuse }
    expect(loadSeeing(device)).toBeNull()
    expect(() => saveSeeing(device, held)).not.toThrow()
    expect(() => forgetSeeing(device)).not.toThrow()
  })
})

describe('what a row says', () => {
  const noon = Date.parse('2027-01-01T18:00Z')
  const quiet = { asking: false, failure: null, now: noon }
  const none = noSeeing(place)
  const tonight = night('2027-01-01')

  test('says why there is nothing for a night', () => {
    expect(seeingOver(tonight, none, quiet).row.summary).toBe(SEEING_NONE.unasked)
    expect(seeingOver(tonight, null, quiet).row.summary).toBe(SEEING_NONE.unasked)
    expect(seeingOver(tonight, null, { ...quiet, asking: true }).row.summary).toBe(SEEING_NONE.asking)
    expect(seeingOver(tonight, null, { ...quiet, failure: 'connection' }).row.summary).toBe(SEEING_NONE.connection)
    expect(seeingOver(tonight, null, { ...quiet, failure: 'answer' }).row.summary).toBe(SEEING_NONE.answer)
    expect(seeingOver(tonight, { ...none, outside: noon }, quiet).row.summary).toBe(SEEING_NONE.outside)
    // Whatever goes on for another night, these are never asked about.
    expect(seeingOver(night('2027-01-06'), none, { ...quiet, failure: 'answer' }).row.summary).toBe(SEEING_NONE.far)
    expect(seeingOver(night('2026-12-30'), none, { ...quiet, asking: true }).row.summary).toBe(SEEING_NONE.over)
  })
  test('a half-finished night shows what came, with the age of its oldest hour', () => {
    const [first = 0, second = 0] = dueHours(tonight, none, noon)
    const run = noon - 6 * HOUR
    const half = withHour(withHour(none, first, { value: 2, run }, noon - HOUR), second, { value: 3, run }, noon)
    const { row, fetched } = seeingOver(tonight, half, { ...quiet, failure: 'connection' })
    expect(row.summary).toBe('poor to average, 2 to 3 of 5, no forecast for part of the night')
    expect(fetched).toBe(noon - HOUR)
    expect(seeingOver(night('2027-01-02'), half, quiet).fetched).toBeNull()
  })
})
