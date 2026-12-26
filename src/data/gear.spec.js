import { expect, test } from 'vitest'
import { FILTERS, RIGS } from './gear.js'

const ids = FILTERS.map((filter) => filter.id)

test('lists the wheel in slot order (D-39)', () => {
  expect(FILTERS.map((filter) => filter.name)).toEqual([
    'Dark filter',
    'Optolong L-Pro',
    'Optolong L-eXtreme',
    'Antlia ALP-T 5 nm SII & Hb',
    'Askar ColourMagic D2',
  ])
})

test('every filter has its own id', () => {
  expect(new Set(ids).size).toBe(ids.length)
})

test('every scope lists only known filters', () => {
  for (const rig of RIGS) expect(ids).toEqual(expect.arrayContaining(rig.filters))
})

test('only the dark filter blocks all light', () => {
  expect(FILTERS.filter((filter) => filter.passes.length === 0).map((filter) => filter.id)).toEqual(['dark'])
})
