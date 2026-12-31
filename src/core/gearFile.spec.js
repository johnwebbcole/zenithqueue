import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { FILTERS, RIGS } from '../data/gear.js'
import { fromBackup, toBackup } from './backup.js'
import { GEAR_FILE_NAME, fromGearFile, toGearFile } from './gearFile.js'
import { exampleGear, toSettings } from './settings.js'

const committed = readFileSync(new URL('../../examples/edgehd8-flt91-gear.json', import.meta.url), 'utf8')
const storedRigs = RIGS.map(({ filters: _, ...rig }) => rig)

/** The example's gear file with parts replaced. */
const file = (/** @type {Record<string, unknown>} */ changes = {}) =>
  JSON.stringify({ ...JSON.parse(toGearFile(exampleGear())), ...changes })

describe('the committed gear file', () => {
  test('gives back the example gear exactly, in order', () => {
    const { gear, error } = fromGearFile(committed)
    expect(error).toBeNull()
    // As text, so that order, ids and `search` all count.
    expect(JSON.stringify(gear)).toBe(JSON.stringify({ rigs: storedRigs, filters: FILTERS }))
  })

  test('is what the app would save today', () => {
    expect(committed).toBe(toGearFile(exampleGear()))
  })

  test('says nothing about a place (D-40)', () => {
    /** @type {string[]} */
    const keys = []
    JSON.parse(committed, (key, value) => {
      keys.push(key)
      return value
    })
    for (const key of ['site', 'horizon', 'horizons', 'lat', 'lon', 'points', 'tz']) expect(keys).not.toContain(key)
  })
})

test('saves only the scopes and filters of the settings', () => {
  const settings = toSettings({
    site: { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' },
    horizons: [{ id: 'mask-1', name: 'Made-up trees', points: [{ az: 0, alt: 10 }] }],
    goals: { m76: 5 },
  })
  expect(Object.keys(JSON.parse(toGearFile(settings)))).toEqual(['app', 'format', 'rigs', 'filters'])
})

test('a file in the project folder is ignored by git if a person saves their own there', () => {
  expect(GEAR_FILE_NAME).toMatch(/^zenithqueue-.*\.json$/)
})

test('an empty wheel is allowed, and so are filters alone', () => {
  expect(fromGearFile(file({ filters: [] })).gear).toEqual({ rigs: storedRigs, filters: [] })
  expect(fromGearFile(file({ rigs: [] })).gear).toEqual({ rigs: [], filters: FILTERS })
})

test.each([
  ['text that isn’t JSON', 'Clear skies', /isn’t a ZenithQueue gear file/],
  ['nothing', '', /isn’t a ZenithQueue gear file/],
  ['JSON of something else', '[1]', /isn’t a ZenithQueue gear file/],
  ['a newer format', file({ format: 2 }), /newer version/],
  ['no format', file({ format: undefined }), /damaged/],
  ['scopes that are not a list', file({ rigs: {} }), /damaged/],
  ['no list of filters', file({ filters: undefined }), /damaged/],
  ['no gear at all', file({ rigs: [], filters: [] }), /no scopes or filters/],
  ['two scopes with one id', file({ rigs: [storedRigs[0], storedRigs[0]] }), /Two of its scopes have the id “f10”/],
  ['two filters with one id', file({ filters: [FILTERS[1], FILTERS[1]] }), /Two of its filters have the id “l-pro”/],
  ['an unusable scope', file({ rigs: [{ ...storedRigs[0], focalMm: 0 }] }), /scope “EdgeHD 8” can’t be used/],
  ['a scope that is nothing', file({ rigs: [null] }), /scope 1 can’t be used/],
  ['an unusable filter', file({ filters: [{ id: 'uv', name: 'UV', passes: ['uv'] }] }), /filter “UV” can’t be used/],
  ['a full backup', toBackup(toSettings({}), new Date('2027-01-08T12:00:00Z')), /full backup.*Backup/],
])('refuses %s, with the reason', (_, text, reason) => {
  const { gear, error } = fromGearFile(text)
  expect(gear).toBeNull()
  expect(error).toMatch(reason)
})

test('a gear file given as a backup is named for what it is', () => {
  expect(fromBackup(committed)).toMatchObject({ settings: null, error: expect.stringMatching(/scopes and filters.*Load gear from a file/) })
})
