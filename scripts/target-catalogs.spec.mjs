import { expect, test } from 'vitest'
import { catalogRow, frameBox, parseVizier, sourcesOf } from './target-catalogs.mjs'

const TSV = [
  '#INFO	something',
  '#Name: VII/9/catalog',
  '_RAJ2000	_DEJ2000	Seq	Diam1	Diam2',
  'deg	deg	 	arcmin	arcmin',
  '--------	--------	----	----	----',
  '266.2937	-28.8533	   1	  40	  10',
  '267.0459	-29.1829	   2	  14	    ',
  '',
  '#Name: VII/9/notes',
  'Seq	Text',
  ' 	 ',
  '---	----',
  '   1	a note',
].join('\n')

test('reads one table of a VizieR reply', () => {
  const rows = parseVizier(TSV, 'VII/9/catalog')
  expect(rows).toHaveLength(2)
  expect(rows[0]).toMatchObject({ Seq: '1', Diam1: '40', _DEJ2000: '-28.8533' })
})

test('a reply without the table is an error, not an empty list', () => {
  expect(() => parseVizier('<!doctype html>', 'VII/9/catalog')).toThrow(/VII\/9/)
})

const tables = { lbn: parseVizier(TSV, 'VII/9/catalog') }

test('a row gives a position and a size with the long side first', () => {
  expect(catalogRow('lbn', '1', tables)).toEqual({ ra: 266.2937, dec: -28.8533, size: [40, 10], angleDeg: null })
})

test('one diameter means a round object', () => {
  expect(catalogRow('lbn', '2', tables).size).toEqual([14, 14])
})

test('a planetary diameter is in arcseconds, and a van den Bergh size is a radius', () => {
  const at = { _RAJ2000: '10', _DEJ2000: '20' }
  const found = {
    pn: [{ ...at, Name: 'A 39', oDiam: '174.0' }],
    vdb: [{ ...at, VdB: '139', BRadMax: '8.5', RRadMax: '5.7' }],
  }
  expect(catalogRow('pn', 'A 39', found).size).toEqual([2.9, 2.9])
  expect(catalogRow('vdb', '139', found).size).toEqual([17, 17])
})

test('a row that is not there is an error', () => {
  expect(() => catalogRow('lbn', '9', tables)).toThrow(/lbn:9/)
})

test('a frame holds objects east and west of each other', () => {
  const box = frameBox([
    { ra: 10, dec: 0, size: [6, 6], angleDeg: null },
    { ra: 10.5, dec: 0, size: [6, 6], angleDeg: null },
  ])
  expect(box.ra).toBeCloseTo(10.25, 4)
  expect(box.dec).toBeCloseTo(0, 4)
  expect(box.size).toEqual([36, 6])
  expect(box.angleDeg).toBe(90)
})

test('a frame follows each object’s angle, and works across 0 hours', () => {
  const box = frameBox([
    { ra: 359.9, dec: 0, size: [10, 2], angleDeg: 0 },
    { ra: 0.1, dec: 0, size: [10, 2], angleDeg: 0 },
  ])
  expect(Math.min(box.ra, 360 - box.ra)).toBeCloseTo(0, 4)
  expect(box.size).toEqual([14, 10])
  expect(box.angleDeg).toBe(90)
})

test('names each source the picks are read from, once, in order', () => {
  /** @type {Parameters<typeof sourcesOf>[0]} */
  const picks = [
    { at: 'sh2:171', sizeFrom: 'lbn:582' },
    { at: 'NGC6853' },
    { at: [1, 2] },
    { frame: ['NGC3623', 'NGC3627'] },
    { at: 'NGC6960', sizeCites: 'ced' },
    { at: 'sh2:1' },
  ]
  expect(sourcesOf(picks)).toEqual(['sh2', 'lbn', 'openngc', 'simbad', 'ced'])
})
