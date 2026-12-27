import { expect, test } from 'vitest'
import {
  filterFields,
  frameArcmin,
  isStoredFilter,
  isStoredRig,
  opticsOf,
  pixelScale,
  rigFields,
  validateFilter,
  validateRig,
  wheelOf,
} from './gear.js'
import { FILTERS, RIGS } from '../data/gear.js'

test.each([
  ['f10', 40, 27, 0.38],
  ['f4', 187, 125, 1.8],
])('%s frame and image scale match the design', (id, width, height, scale) => {
  const rig = RIGS.find((r) => r.id === id)
  if (!rig) throw new Error(`no rig ${id}`)
  const [w, h] = frameArcmin(rig)
  expect(Math.round(w)).toBe(width)
  expect(Math.round(h)).toBe(height)
  expect(pixelScale(rig)).toBeCloseTo(scale, 2)
})

const example = /** @type {import('./gear.js').Rig} */ (RIGS[0])
const good = rigFields(example)

test('an example scope reads into the form and back without changing', () => {
  const { id: _, filters: __, ...spec } = example
  expect(validateRig(good)).toEqual({ rig: spec, errors: null })
})

test('a new scope starts at 30°, with no reducer', () => {
  expect(rigFields(null)).toMatchObject({ name: '', focalMm: '', reducer: '1', minAltDeg: '30' })
})

const numbers = /** @type {const} */ (['focalMm', 'reducer', 'apertureMm', 'wPx', 'hPx', 'pixelUm', 'refocusEveryC'])

test.each(numbers)('%s can’t be zero, negative, text or empty', (key) => {
  for (const text of ['0', '-5', 'wide', '', ' ', '1e999']) {
    const result = validateRig({ ...good, [key]: text })
    expect(result.rig, `${key}=${text}`).toBeNull()
    expect(result.errors?.[key], `${key}=${text}`).toBeTruthy()
  }
})

test('gives a message for every field that is wrong, and one for a blank name', () => {
  const result = validateRig({ ...good, name: '  ', camera: '', focalMm: 'x', wPx: '10.5' })
  expect(Object.keys(result.errors ?? {}).sort()).toEqual(['camera', 'focalMm', 'name', 'wPx'])
})

test('the minimum altitude runs from 30° up (D-13)', () => {
  expect(validateRig({ ...good, minAltDeg: '40' }).rig?.minAltDeg).toBe(40)
  expect(validateRig({ ...good, minAltDeg: '29' }).errors?.minAltDeg).toBeTruthy()
  expect(validateRig({ ...good, minAltDeg: '90' }).errors?.minAltDeg).toBeTruthy()
})

test('a refocus may take no time, but not less', () => {
  expect(validateRig({ ...good, refocusMin: '0' }).errors).toBeNull()
  expect(validateRig({ ...good, refocusMin: '-1' }).errors?.refocusMin).toBeTruthy()
})

test('stores the focal length with the reducer applied', () => {
  expect(validateRig({ ...good, focalMm: '540', reducer: '0.8' }).rig?.focalMm).toBe(432)
  expect(opticsOf({ ...good, focalMm: '540', reducer: '0.8' })?.focalMm).toBe(432)
})

test('frame and image scale follow the optics before the rest is filled in', () => {
  const typed = { ...rigFields(null), focalMm: '2032', wPx: '6248', hPx: '4176', pixelUm: '3.76' }
  const optics = opticsOf(typed)
  expect(optics?.frame.map(Math.round)).toEqual([40, 27])
  expect(optics?.scale).toBeCloseTo(0.38, 2)
  expect(opticsOf({ ...typed, focalMm: '0' })).toBeNull()
})

test('a filter with no bands is valid', () => {
  expect(validateFilter({ name: 'Cover', passes: [] })).toEqual({ filter: { name: 'Cover', passes: [] }, errors: null })
})

test('a filter needs a name, and passes all colors or single lines, not both', () => {
  expect(validateFilter({ name: ' ', passes: ['ha'] }).errors?.name).toBeTruthy()
  expect(validateFilter({ name: 'Both', passes: ['broadband', 'ha'] }).errors?.passes).toBeTruthy()
  expect(filterFields(null)).toEqual({ name: '', passes: [] })
})

test('knows a stored scope or filter from a damaged one', () => {
  const { filters: _, ...stored } = example
  expect(isStoredRig(stored)).toBe(true)
  expect(isStoredRig({ ...stored, focalMm: '2032' })).toBe(false)
  expect(isStoredRig({ ...stored, focalMm: 0 })).toBe(false)
  expect(isStoredRig({ ...stored, id: 'a:b' })).toBe(false)
  expect(isStoredRig({ ...stored, sensor: undefined })).toBe(false)
  expect(isStoredRig(null)).toBe(false)
  for (const filter of FILTERS) expect(isStoredFilter(filter), filter.name).toBe(true)
  expect(isStoredFilter({ id: 'x', name: 'x', passes: ['uv'] })).toBe(false)
  expect(isStoredFilter({ id: 'x', name: 'x' })).toBe(false)
})

test('a filter with no bands stays in the wheel', () => {
  expect(wheelOf(example, FILTERS).map((f) => f.id)).toContain('dark')
})
