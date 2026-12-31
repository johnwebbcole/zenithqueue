import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import { rigFields } from '../core/gear.js'
import { FILTERS, RIGS } from '../data/gear.js'
import FilterList from './FilterList.svelte'
import RigForm from './RigForm.svelte'
import ScopeList from './ScopeList.svelte'

const rig = /** @type {import('../core/gear.js').Rig} */ (RIGS[0])
const plain = (/** @type {string} */ html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
const none = () => []

const scopes = (/** @type {import('../core/gear.js').Rig[]} */ rigs) =>
  render(ScopeList, { props: { rigs, uses: none, onsave: () => {}, onremove: () => {} } }).body
const wheel = (/** @type {import('../core/gear.js').Filter[]} */ filters) =>
  render(FilterList, { props: { filters, uses: none, onsave: () => {}, onremove: () => {}, onmove: () => {} } }).body

test('shows each scope’s frame and image scale', () => {
  expect(plain(scopes(RIGS))).toContain('2032 mm, f/10. Frame 40 × 27 arcmin, at 0.38 arcsec/pixel.')
  expect(plain(scopes(RIGS))).toContain('Frame 187 × 125 arcmin, at 1.80 arcsec/pixel.')
})

test('the last scope can’t be removed', () => {
  expect(scopes([rig])).toMatch(/aria-label="Remove EdgeHD 8" disabled/)
  expect(plain(scopes([rig]))).toContain('The last scope can’t be removed.')
  expect(scopes(RIGS)).not.toMatch(/aria-label="Remove EdgeHD 8" disabled/)
})

test('lists the wheel in slot order, and says when no filter lets light through', () => {
  const body = plain(wheel(FILTERS))
  expect(body).toContain('1. Dark filter blocks all light')
  expect(body).toContain('Optolong L-eXtreme Ha + OIII')
  expect(body).not.toContain('no target can be listed')
  expect(plain(wheel(FILTERS.slice(0, 1)))).toContain('no target can be listed or planned')
})

test('says when no scope or filter is set up, and still offers to add one', () => {
  expect(plain(scopes([]))).toMatch(/No scope is set up\..*Add a scope/)
  expect(scopes([])).not.toContain('The last scope')
  expect(plain(wheel([]))).toMatch(/No filter is set up, so no target can be listed or planned\..*Add a filter/)
  // Nothing is wrong yet, so nothing is announced as an error.
  expect(wheel([])).not.toContain('role="alert"')
})

test('the form shows the frame of what it holds', () => {
  const body = plain(render(RigForm, { props: { rig, title: 'Edit', onsave: () => {}, oncancel: () => {} } }).body)
  expect(rigFields(rig).focalMm).toBe('2032')
  expect(body).toContain('At 2032 mm, the frame is 40 × 27 arcmin , at 0.38 arcsec/pixel')
})
