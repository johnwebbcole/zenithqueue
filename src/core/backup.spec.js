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

const now = new Date('2027-01-08T12:00:00Z')

const settings = {
  site: { name: 'Chicago', lat: 41.88, lon: -87.63, elevM: 182, tz: 'America/Chicago' },
  horizon: {
    name: 'Made-up trees',
    points: [
      { az: 0, alt: 10 },
      { az: 180, alt: 25.5 },
    ],
  },
}

const empty = { site: null, horizon: null }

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
  const later = { ...settings, horizons: [{ name: 'Winter' }] }
  expect(fromBackup(toBackup(later, now)).settings).toEqual(later)
})

test('rejects a file from a newer version, and says to update', () => {
  const result = fromBackup(file({ format: 2 }))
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
  ['a tree line with no points', { settings: { ...settings, horizon: { name: 'x', points: [] } } }],
  ['a tree line with a bad point', { settings: { ...settings, horizon: { name: 'x', points: [{ az: 0 }] } } }],
  [
    'a tree line out of order',
    { settings: { ...settings, horizon: { name: 'x', points: [{ az: 90, alt: 1 }, { az: 0, alt: 1 }] } } },
  ],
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
  expect(hasSettings({ ...empty, horizon: settings.horizon })).toBe(true)
})

test('is backed up until the settings change', () => {
  const store = memoryStore()
  expect(isBackedUp(loadBackupRecord(store), settings)).toBe(false)
  saveBackupRecord(store, settings, now.toISOString())
  const record = loadBackupRecord(store)
  expect(record?.exported).toBe(now.toISOString())
  expect(isBackedUp(record, settings)).toBe(true)
  expect(isBackedUp(record, { ...settings, horizon: null })).toBe(false)
})

test('a damaged backup record counts as never backed up', () => {
  expect(loadBackupRecord(memoryStore({ 'zenithqueue.backup': '{oops' }))).toBeNull()
  expect(loadBackupRecord(memoryStore({ 'zenithqueue.backup': '{}' }))).toBeNull()
})
