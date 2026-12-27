import { expect, test } from 'vitest'
import { FILTERS } from '../data/gear.js'
import { TARGETS } from '../data/targets.js'
import { filterUses, rigUses } from './gearUses.js'

test('says which saved angles and nights use a scope', () => {
  const angles = { 'f4:m31': 20, 'f4:m42': 90, 'f10:m1': 0 }
  const choices = [{ date: '2027-01-08', rigId: 'f4', seeing: /** @type {const} */ ('average') }]
  expect(rigUses({ angles }, choices, 'f4')).toEqual([
    'It is the scope chosen for 1 night, which will need another.',
    'The camera angles saved for it, 2 of them, go unused.',
  ])
  expect(rigUses({}, [], 'f4')).toEqual([])
})

test('says how many targets a filter is picked for, and how many would be left with none', () => {
  const lPro = filterUses({ id: 'l-pro', filters: FILTERS, targets: TARGETS }).join(' ')
  expect(lPro).toMatch(/It is the filter picked for \d+ targets\./)
  expect(lPro).toMatch(/(All|\d+) of them would have no filter that suits them/)
  const extreme = filterUses({ id: 'l-extreme', filters: FILTERS, targets: TARGETS }).join(' ')
  expect(extreme).toMatch(/picked for \d+ targets/)
  expect(extreme).not.toContain('no filter that suits')
})

test('says nothing for a filter that nothing uses', () => {
  expect(filterUses({ id: 'dark', filters: FILTERS, targets: TARGETS })).toEqual([])
})

test('counts the targets with collected hours under a filter', () => {
  const imported = { made: '', nights: [], targets: { m31: { dark: 1 }, m42: { 'l-pro': 2 } } }
  expect(filterUses({ id: 'dark', filters: FILTERS, targets: TARGETS, imported })).toEqual([
    'Collected hours on 1 target are listed under it. They still count.',
  ])
})

test('counts hours listed under the header name of a filter', () => {
  const filters = [...FILTERS, { id: 'filter-1', name: 'Baader Ha', passes: [] }]
  const imported = { made: '', nights: [], targets: { m31: { Ha: 1 }, m42: { 'filter-1': 2, HA: 1 } } }
  expect(filterUses({ id: 'filter-1', filters, targets: TARGETS, imported })).toContain(
    'Collected hours on 2 targets are listed under it. They still count.',
  )
})
