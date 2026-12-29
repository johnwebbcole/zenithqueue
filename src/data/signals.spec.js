import { expect, test } from 'vitest'
import file from './signals.json' with { type: 'json' }
import { TARGETS } from './targets.js'

const measured = Object.entries(/** @type {Record<string, Record<string, number>>} */ (file.targets))

test('every id is a target, sorted', () => {
  const ids = new Set(TARGETS.map(({ id }) => id))
  expect(measured.map(([id]) => id).filter((id) => !ids.has(id))).toEqual([])
  expect(measured.map(([id]) => id)).toEqual(measured.map(([id]) => id).sort())
  expect(measured.length).toBeGreaterThan(0)
})

test('every target has ha, oiii and sii from 0 to 1', () => {
  const bad = measured.filter(
    ([, signal]) =>
      Object.keys(signal).join() !== 'ha,oiii,sii' || !Object.values(signal).every((v) => v >= 0 && v <= 1),
  )
  expect(bad).toEqual([])
})

test('carries the survey’s license and credit', () => {
  expect(file.license).toBe('CC BY-NC-SA 4.0')
  expect(file.licenseUrl).toContain('by-nc-sa')
  expect(file.credit).toContain('Ziegenbalg')
})
