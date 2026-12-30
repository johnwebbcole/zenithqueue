import { describe, expect, test } from 'vitest'
import { fillFromDevice, firstWrongField, isBlankSite, parseSite, siteFields, toggleSign } from './site.js'

// City centers only.
const chicago = { name: 'Chicago', lat: '41.88', lon: '-87.63', elevM: '182', tz: 'America/Chicago' }

/** @param {Partial<import('./site.js').SiteFields>} changes */
const parse = (changes) => parseSite({ ...chicago, ...changes })

describe('parseSite', () => {
  test('returns a Site with numbers, west negative', () => {
    expect(parse({})).toEqual({
      site: { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' },
      errors: null,
    })
  })
  test('takes a southern and eastern site', () => {
    const fields = { name: 'Sydney', lat: '-33.87', lon: '151.21', elevM: '58', tz: 'Australia/Sydney' }
    expect(parseSite(fields).site).toEqual({
      name: 'Sydney',
      lat: -33.87,
      lon: 151.21,
      elevM: 58,
      tz: 'Australia/Sydney',
    })
  })
  test('counts exactly 0 as a latitude, longitude and elevation', () => {
    expect(parse({ lat: '0', lon: '0', elevM: '0' }).site).toMatchObject({ lat: 0, lon: 0, elevM: 0 })
  })
  test('ignores spaces around values and reads a typographic minus', () => {
    expect(parse({ name: ' Chicago ', lon: ' −87.63 ', tz: ' America/Chicago ' }).site).toMatchObject({
      name: 'Chicago',
      lon: -87.63,
      tz: 'America/Chicago',
    })
  })

  test.each(
    /** @type {const} */ ([
      ['lat', '-90', '-90.001'],
      ['lat', '90', '90.001'],
      ['lon', '-180', '-180.001'],
      ['lon', '180', '180.001'],
      ['elevM', '-500', '-500.1'],
      ['elevM', '9000', '9000.1'],
    ]),
  )('accepts %s at %s and not at %s', (field, limit, past) => {
    expect(parse({ [field]: limit }).site?.[field]).toBe(Number(limit))
    const result = parse({ [field]: past })
    expect(result.site).toBeNull()
    expect(Object.keys(result.errors ?? {})).toEqual([field])
  })

  test.each(/** @type {const} */ (['name', 'lat', 'lon', 'elevM', 'tz']))('asks for an empty %s', (field) => {
    const result = parse({ [field]: '  ' })
    expect(result.site).toBeNull()
    expect(result.errors).toEqual({ [field]: expect.stringContaining('Enter') })
  })

  test.each(['north', '41,88', '41.88°', '0x10', 'Infinity', 'NaN', '-', '.'])(
    'says %s is not a number, in each number field',
    (text) => {
      expect(parse({ lat: text, lon: text, elevM: text }).errors).toEqual({
        lat: expect.stringContaining('number'),
        lon: expect.stringContaining('number'),
        elevM: expect.stringContaining('number'),
      })
    },
  )

  test('rejects a time zone the device doesn’t know', () => {
    expect(parse({ tz: 'Mars/Olympus_Mons' }).errors).toEqual({ tz: expect.stringContaining('time zone') })
  })
})

describe('firstWrongField', () => {
  test.each(
    /** @type {const} */ ([
      ['name', { tz: 'x', elevM: 'x', lon: 'x', lat: 'x', name: 'x' }],
      ['lat', { tz: 'x', elevM: 'x', lon: 'x', lat: 'x' }],
      ['lon', { tz: 'x', elevM: 'x', lon: 'x' }],
      ['elevM', { tz: 'x', elevM: 'x' }],
      ['tz', { tz: 'x' }],
    ]),
  )('picks %s, the first in form order, whatever order the errors were added', (key, errors) => {
    expect(firstWrongField(errors)).toBe(key)
  })
  test('gives none when nothing is wrong', () => {
    expect(firstWrongField({})).toBeNull()
  })
})

describe('isBlankSite', () => {
  const empty = siteFields(null, 'America/Chicago')

  test('counts a form holding only the time zone as empty', () => {
    expect(isBlankSite(empty)).toBe(true)
    expect(isBlankSite({ ...empty, tz: '' })).toBe(true)
    expect(isBlankSite({ ...empty, name: '  ', lat: ' ' })).toBe(true)
  })
  test.each(/** @type {const} */ (['name', 'lat', 'lon', 'elevM']))('is not empty once %s is typed', (field) => {
    expect(isBlankSite({ ...empty, [field]: '0' })).toBe(false)
  })
})

describe('siteFields', () => {
  test('starts empty, with the device’s time zone', () => {
    expect(siteFields(null, 'Asia/Tokyo')).toEqual({ name: '', lat: '', lon: '', elevM: '', tz: 'Asia/Tokyo' })
  })
  test('shows a saved site, including zeros, and keeps its time zone', () => {
    const site = { name: 'Null Island', lat: 0, lon: 0, elevM: 0, tz: 'UTC' }
    expect(siteFields(site, 'Asia/Tokyo')).toEqual({ name: 'Null Island', lat: '0', lon: '0', elevM: '0', tz: 'UTC' })
  })
})

describe('fillFromDevice', () => {
  const coords = { latitude: -33.8688197, longitude: 151.2092955, altitude: 58.4 }

  test('fills the position and time zone and keeps the name', () => {
    expect(fillFromDevice(chicago, coords, 'Australia/Sydney')).toEqual({
      name: 'Chicago',
      lat: '-33.86882',
      lon: '151.2093',
      elevM: '58',
      tz: 'Australia/Sydney',
    })
  })
  test('leaves elevation alone when the device doesn’t report it', () => {
    expect(fillFromDevice(chicago, { ...coords, altitude: null }, 'UTC').elevM).toBe('182')
  })
  test('fills an elevation of exactly 0', () => {
    expect(fillFromDevice(chicago, { ...coords, altitude: 0 }, 'UTC').elevM).toBe('0')
  })
})

describe('toggleSign', () => {
  test.each([
    ['87.63', '-87.63'],
    ['-87.63', '87.63'],
    ['−87.63', '87.63'],
    ['+87.63', '-87.63'],
    ['', '-'],
    ['-', ''],
  ])('turns "%s" into "%s"', (before, after) => {
    expect(toggleSign(before)).toBe(after)
  })
})
