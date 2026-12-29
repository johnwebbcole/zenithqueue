import { expect, test } from 'vitest'
import { hashFor, parseHash, readView, writtenView } from './route.js'

test.each([
  ['', '', ''],
  ['#targets', 'targets', ''],
  ['#targets/m1', 'targets', 'm1'],
  ['#targets/sh2-274', 'targets', 'sh2-274'],
  ['#targets/', 'targets', ''],
  ['#targets/a/b', 'targets', 'a/b'],
])('reads %j as screen %j and id %j', (hash, screen, id) => {
  expect(parseHash(hash)).toMatchObject({ screen, id })
})

const rigIds = ['f10', 'f4']
const read = (/** @type {string} */ hash) => readView(parseHash(hash).query, rigIds)

test('keeps the query apart from the screen and the id', () => {
  expect(parseHash('#targets/m1?date=2027-01-08&scope=f4')).toMatchObject({ screen: 'targets', id: 'm1' })
})

test.each([
  ['#targets/m1?date=2027-01-08&scope=f4', '2027-01-08', 'f4'],
  ['#tonight?date=2028-02-29', '2028-02-29', null],
  ['#targets?scope=f10', null, 'f10'],
  // Impossible and malformed dates, and a scope that has been deleted or never was, are ignored.
  ['#targets?date=2027-02-29&scope=f4', null, 'f4'],
  ['#targets?date=2027-13-01', null, null],
  ['#targets?date=2027-1-8', null, null],
  ['#targets?date=', null, null],
  ['#targets?date=2027-01-08&scope=sold', '2027-01-08', null],
  ['#targets?scope=', null, null],
])('reads %j as date %j and scope %j', (hash, date, rigId) => {
  expect(read(hash)).toEqual({ date, rigId })
})

test.each(['', '#targets', '#targets/m1', '#targets/m1?', '#targets?other=1'])(
  'reads nothing about the night from %j',
  (hash) => {
    expect(read(hash)).toBeNull()
  },
)

test.each([
  [{ screen: 'targets', id: '' }, { date: null, rigId: null }, '#targets'],
  [{ screen: 'targets', id: 'm1' }, { date: '2027-01-08', rigId: 'f4' }, '#targets/m1?date=2027-01-08&scope=f4'],
  [{ screen: 'tonight', id: '' }, { date: '2027-01-08', rigId: null }, '#tonight?date=2027-01-08'],
  [{ screen: 'targets', id: '' }, { date: null, rigId: 'f4' }, '#targets?scope=f4'],
  // The other screens aren't about a chosen night. Next up is always tonight.
  [{ screen: 'next', id: '' }, { date: '2027-01-08', rigId: 'f4' }, '#next'],
  [{ screen: 'setup', id: '' }, { date: '2027-01-08', rigId: 'f4' }, '#setup'],
])('writes %j with %j as %j, and reads it back', (place, view, hash) => {
  expect(hashFor(place, view)).toBe(hash)
  if (hash.includes('?')) expect(read(hash)).toEqual(view)
})

test('leaves an id in the address as it is, and escapes a scope id', () => {
  const view = { date: null, rigId: 'my scope&1' }
  const hash = hashFor({ screen: 'targets', id: 'sh2-274' }, view)
  expect(hash).toBe('#targets/sh2-274?scope=my+scope%261')
  expect(readView(parseHash(hash).query, ['my scope&1'])).toEqual(view)
})

const night = { tonight: '2026-12-28', ownRigId: 'f10', rigIds }

test.each([
  [{ date: null, rigId: null }, { date: null, rigId: null }],
  [{ date: '2027-01-08', rigId: 'f4' }, { date: '2027-01-08', rigId: 'f4' }],
  // Tonight and the night's own scope go without saying.
  [{ date: '2026-12-28', rigId: 'f10' }, { date: null, rigId: null }],
  // An emptied date field, and a scope deleted since it was looked at.
  [{ date: '', rigId: 'sold' }, { date: null, rigId: null }],
])('says of %j only %j', (plan, view) => {
  expect(writtenView(plan, night)).toEqual(view)
})
