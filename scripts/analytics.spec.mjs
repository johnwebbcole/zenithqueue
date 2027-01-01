import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { readMeasurementId } from './analytics.mjs'

// Made up.
const ID = 'G-MADEUP0001'

/** @type {string} */
let dir
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'analytics-spec-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

/** @param {string} content @param {string} [folder] */
function settingsFile(content, folder = '') {
  mkdirSync(join(dir, folder), { recursive: true })
  writeFileSync(join(dir, folder, '.env.local'), content)
}

test('there is no ID without a setting', () => {
  expect(readMeasurementId([dir], {})).toBeNull()
  settingsFile('SOMETHING_ELSE=1\nZENITHQUEUE_GA_MEASUREMENT_ID=\n')
  expect(readMeasurementId([dir], {})).toBeNull()
})

test('Vite’s own name for it isn’t read', () => {
  settingsFile(`VITE_GA_MEASUREMENT_ID=${ID}\n`)
  expect(readMeasurementId([dir], { VITE_GA_MEASUREMENT_ID: ID })).toBeNull()
})

test('the environment wins, then the first folder that has one', () => {
  settingsFile('ZENITHQUEUE_GA_MEASUREMENT_ID="G-FOLDERA001"\n', 'a')
  settingsFile('ZENITHQUEUE_GA_MEASUREMENT_ID=G-FOLDERB001\n', 'b')
  const folders = [join(dir, 'none'), join(dir, 'a'), join(dir, 'b')]
  expect(readMeasurementId(folders, {})).toBe('G-FOLDERA001')
  expect(readMeasurementId(folders, { ZENITHQUEUE_GA_MEASUREMENT_ID: ID })).toBe(ID)
})

test('an ID that isn’t one is refused without being repeated', () => {
  const read = () => readMeasurementId([dir], { ZENITHQUEUE_GA_MEASUREMENT_ID: 'secret-thing' })
  expect(read).toThrow(/ZENITHQUEUE_GA_MEASUREMENT_ID isn’t/)
  expect(read).not.toThrow(/secret-thing/)
})
