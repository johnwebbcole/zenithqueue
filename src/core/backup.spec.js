import { expect, test } from 'vitest'
import {
  backupFileName,
  fromBackup,
  hasSettings,
  isBackedUp,
  loadBackupRecord,
  saveBackupRecord,
  toBackup,
} from './backup.js'
import { raiseTrees } from './horizon.js'
import { exampleGear, toSettings, withFilter, withRig } from './settings.js'

const now = new Date('2027-01-08T12:00:00Z')

const settings = {
  site: { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' },
  horizons: [
    {
      id: 'mask-1',
      name: 'Made-up trees',
      points: [
        { az: 0, alt: 10 },
        { az: 180, alt: 25.5 },
      ],
    },
    { id: 'mask-2', name: 'Bare trees', points: [{ az: 0, alt: 5 }] },
  ],
  horizonId: 'mask-2',
  ...exampleGear(),
}
const mask = /** @type {import('./settings.js').Mask} */ (settings.horizons[0])

const empty = { site: null, horizons: [], horizonId: null, rigs: [], filters: [] }

/** @param {Record<string, string>} [items] */
const memoryStore = (items = {}) => ({
  getItem: (/** @type {string} */ key) => items[key] ?? null,
  setItem: (/** @type {string} */ key, /** @type {string} */ value) => void (items[key] = value),
})

/** A backup file with parts replaced. */
const file = (/** @type {Record<string, unknown>} */ changes = {}) =>
  JSON.stringify({ ...JSON.parse(toBackup(settings, now)), ...changes })

test('a round trip gives back identical settings and the export time', () => {
  expect(fromBackup(toBackup(settings, now))).toEqual({
    settings,
    exported: now.toISOString(),
    error: null,
  })
})

test('empty settings survive a round trip', () => {
  expect(fromBackup(toBackup(empty, now)).settings).toEqual(empty)
})

test('keeps a field this version does not know', () => {
  const later = { ...settings, gear: [{ name: 'New scope' }] }
  expect(fromBackup(toBackup(later, now)).settings).toEqual(later)
})

test('writes format 3, which an app that needs a scope refuses, saying to update', () => {
  // The app before it took an empty list of scopes for a damaged file, but checked the format first.
  expect(JSON.parse(toBackup(settings, now)).format).toBe(3)
})

test('restores a format 1 file, with its tree line as the only mask', () => {
  const old = { site: settings.site, horizon: { name: mask.name, points: mask.points } }
  expect(fromBackup(file({ format: 1, settings: old })).settings).toEqual({
    site: settings.site,
    horizons: [mask],
    horizonId: 'mask-1',
    ...exampleGear(),
  })
})

test('restores a format 1 file with nothing set but the gear it was made with', () => {
  expect(fromBackup(file({ format: 1, settings: { site: null, horizon: null } })).settings).toEqual({ ...empty, ...exampleGear() })
})

test('rejects a file from a newer version, and says to update', () => {
  const result = fromBackup(file({ format: 4 }))
  expect(result.settings).toBeNull()
  expect(result.error).toMatch(/newer version/)
})

test('rejects text that is not JSON', () => {
  expect(fromBackup('0,10\n180,20').error).toMatch(/isn’t a ZenithQueue backup/)
})

test.each(['null', '42', '[]', '{}', '{"name":"other-app","settings":{}}'])(
  'rejects JSON from something else: %s',
  (text) => {
    expect(fromBackup(text).error).toMatch(/isn’t a ZenithQueue backup/)
  },
)

test.each([
  ['no format number', { format: undefined }],
  ['no export time', { exported: 'yesterday' }],
  ['no settings', { settings: undefined }],
  ['a latitude out of range', { settings: { ...settings, site: { ...settings.site, lat: 91 } } }],
  ['a site with text for a number', { settings: { ...settings, site: { ...settings.site, lon: '1' } } }],
  ['an unknown time zone', { settings: { ...settings, site: { ...settings.site, tz: 'Moon/Base' } } }],
  ['a tree line with no points', { settings: { horizon: { name: 'x', points: [] } } }],
  ['a tree line with a bad point', { settings: { horizon: { name: 'x', points: [{ az: 0 }] } } }],
  ['a tree line out of order', { settings: { horizon: { name: 'x', points: [{ az: 90, alt: 1 }, { az: 0, alt: 1 }] } } }],
  ['masks that are not a list', { settings: { ...settings, horizons: {} } }],
  ['a mask with no points', { settings: { ...settings, horizons: [{ ...mask, points: [] }] } }],
  ['a mask with no name', { settings: { ...settings, horizons: [{ ...mask, name: ' ' }] } }],
  ['a mask with no id', { settings: { ...settings, horizons: [{ name: 'x', points: mask.points }] } }],
  ['two masks with one id', { settings: { ...settings, horizons: [mask, mask] } }],
  ['a choice of a mask it lacks', { settings: { ...settings, horizonId: 'mask-9' } }],
])('rejects a damaged backup with %s', (_, changes) => {
  const result = fromBackup(file(changes))
  expect(result.settings).toBeNull()
  expect(result.error).toMatch(/damaged/)
})

test('names the file for the day on this device, with an ending git ignores', () => {
  expect(backupFileName(new Date(2027, 0, 8, 23, 30))).toBe('zenithqueue-2027-01-08.zenithqueue.json')
})

test('there is something to export once anything is saved', () => {
  expect(hasSettings(empty)).toBe(false)
  expect(hasSettings({ ...empty, site: settings.site })).toBe(true)
  expect(hasSettings({ ...empty, horizons: settings.horizons })).toBe(true)
})

test('is backed up until the settings change', () => {
  const store = memoryStore()
  expect(isBackedUp(loadBackupRecord(store), settings)).toBe(false)
  saveBackupRecord(store, settings, now.toISOString())
  const record = loadBackupRecord(store)
  expect(record?.exported).toBe(now.toISOString())
  expect(isBackedUp(record, settings)).toBe(true)
  expect(isBackedUp(record, { ...settings, horizonId: 'mask-1' })).toBe(false)
})

test('a backup recorded before masks had a list still counts after the upgrade', () => {
  const old = { site: settings.site, horizon: { name: mask.name, points: mask.points } }
  const record = { exported: now.toISOString(), settings: JSON.stringify(old) }
  expect(isBackedUp(record, { site: settings.site, horizons: [mask], horizonId: 'mask-1', ...exampleGear() })).toBe(true)
  expect(isBackedUp(record, settings)).toBe(false)
  expect(isBackedUp({ ...record, settings: '{oops' }, settings)).toBe(false)
})

test('a damaged backup record counts as never backed up', () => {
  expect(loadBackupRecord(memoryStore({ 'zenithqueue.backup': '{oops' }))).toBeNull()
  expect(loadBackupRecord(memoryStore({ 'zenithqueue.backup': '{}' }))).toBeNull()
})

test('carries the exposure length, and rejects one that makes no sense', () => {
  expect(fromBackup(toBackup({ ...settings, subSec: 180 }, now)).settings?.subSec).toBe(180)
  for (const subSec of [0, -5, '300', null, 7200]) {
    expect(fromBackup(file({ settings: { ...settings, subSec } })).error).toMatch(/damaged/)
  }
})

test('carries which times are left at their guess, and rejects a list that can’t be one', () => {
  const chosen = { ...settings, guesses: ['setupMin'] }
  expect(fromBackup(toBackup(chosen, now)).settings).toEqual(chosen)
  expect(fromBackup(file({ settings: { ...settings, guesses: [4] } })).error).toMatch(/damaged/)
})

test('carries the hour goals, and rejects ones that can’t be goals', () => {
  const aimed = { ...settings, goals: { m76: 12 } }
  expect(fromBackup(toBackup(aimed, now)).settings).toEqual(aimed)
  for (const goals of [{ m76: 'lots' }, { m76: 0 }, [4], null]) {
    expect(fromBackup(file({ settings: { ...settings, goals } })).error).toMatch(/damaged/)
  }
})

test('carries the chosen camera angles, and rejects ones that aren’t numbers', () => {
  const angled = { ...settings, angles: { 'f4:m76': 40 } }
  expect(fromBackup(toBackup(angled, now)).settings).toEqual(angled)
  for (const angles of [{ 'f4:m76': 'north' }, { 'f4:m76': 180 }, [40], null]) {
    expect(fromBackup(file({ settings: { ...settings, angles } })).error).toMatch(/damaged/)
  }
})

test('a tree line raised by Hit the trees survives backup and restore', () => {
  const raised = raiseTrees(mask.points, 1.25, 41.375)
  const corrected = { ...settings, horizons: [{ ...mask, points: raised }], horizonId: mask.id }
  expect(raised.length).toBeGreaterThan(mask.points.length)
  expect(fromBackup(toBackup(corrected, now)).settings).toEqual(corrected)
})

test('a trace whose north is from the compass still says so after a restore', () => {
  const traced = { ...settings, horizons: [{ ...mask, compassNorth: /** @type {const} */ (true) }], horizonId: mask.id }
  expect(fromBackup(toBackup(traced, now)).settings).toEqual(traced)
  expect(fromBackup(toBackup(settings, now)).settings?.horizons[0]).not.toHaveProperty('compassNorth')
  const odd = { ...settings, horizons: [{ ...mask, compassNorth: 'yes' }], horizonId: mask.id }
  expect(fromBackup(file({ settings: odd })).error).toMatch(/damaged/)
})

const gear = exampleGear()
const scope = /** @type {import('./gear.js').StoredRig} */ (gear.rigs[0])
const filter = /** @type {import('./gear.js').Filter} */ (gear.filters[1])

test('carries your own scopes and filters', () => {
  const own = withFilter(withRig(settings, { ...scope, name: 'Mine' }, null), { name: 'Cover', passes: [] }, null)
  expect(fromBackup(toBackup(own, now)).settings).toEqual(own)
  const none = { ...settings, filters: [] }
  expect(fromBackup(toBackup(none, now)).settings).toEqual(none)
})

test.each([1, 2])('a format %i backup, which left unedited gear out, restores the example gear', (format) => {
  const { rigs: _, filters: __, ...before } = settings
  const { settings: restored, error } = fromBackup(file({ format, settings: before }))
  expect(error).toBeNull()
  expect(restored).toEqual({ ...before, ...exampleGear() })
})

test('a backup with no gear restores as none', () => {
  const none = { ...settings, rigs: [], filters: [] }
  expect(fromBackup(toBackup(none, now)).settings).toEqual(none)
})

test('updating the app alone doesn’t ask for another backup', () => {
  const { rigs: _, filters: __, ...before } = settings
  const record = { exported: now.toISOString(), settings: JSON.stringify(before) }
  expect(isBackedUp(record, toSettings(before))).toBe(true)
  expect(isBackedUp(record, { ...settings, filters: [] })).toBe(false)
})

test('gear alone is worth a backup, and no gear isn’t', () => {
  expect(hasSettings(toSettings(null))).toBe(false)
  expect(hasSettings({ ...toSettings(null), ...exampleGear() })).toBe(true)
})

test.each([
  ['scopes that are not a list', { rigs: {} }],
  ['a scope with no focal length', { rigs: [{ ...scope, focalMm: 0 }] }],
  ['two scopes with one id', { rigs: [scope, scope] }],
  ['filters that are not a list', { filters: null }],
  ['a filter passing an unknown line', { filters: [{ ...filter, passes: ['uv'] }] }],
  ['two filters with one id', { filters: [filter, filter] }],
])('rejects a damaged backup with %s', (_, changes) => {
  expect(fromBackup(file({ settings: { ...settings, ...changes } })).error).toMatch(/damaged/)
})

test('carries the choice of a cloud forecast, and rejects one that is neither on nor off', () => {
  const on = { ...settings, cloudForecast: true }
  expect(fromBackup(toBackup(on, now)).settings).toEqual(on)
  expect(fromBackup(toBackup({ ...settings, cloudForecast: false }, now)).settings).toEqual(settings)
  expect(fromBackup(file({ settings: { ...settings, cloudForecast: 'yes' } })).error).toMatch(/damaged/)
  for (const seeingForecast of [true, false]) {
    expect(fromBackup(toBackup({ ...on, seeingForecast }, now)).settings).toEqual({ ...on, seeingForecast })
  }
  expect(fromBackup(file({ settings: { ...on, seeingForecast: 'yes' } })).error).toMatch(/damaged/)
})
