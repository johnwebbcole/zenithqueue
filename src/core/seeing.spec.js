import { describe, expect, test } from 'vitest'
import { SEEING_NONE, isSeeingValue, seeingRow } from './seeing.js'

const HOUR = 3_600_000
/** Dark from 02:10 to 05:40 in Greenwich: hours 2 to 6, the first and last cut. */
const night = { start: new Date('2027-01-05T02:10Z'), end: new Date('2027-01-05T05:40Z') }
const two = Date.parse('2027-01-05T02:00Z')
/** A row for these values from 2 o'clock on, wherever they came from. */
const row = (/** @type {(number | null)[]} */ ...values) =>
  seeingRow(night, (time) => values[(time - two) / HOUR] ?? null, 'No forecast: made up')

describe('the seeing row', () => {
  test('has a cell for each hour, numbered 1 to 5, on the same hours as the other rows', () => {
    const { label, cells } = row(1, 2, 3, 4, 5)
    expect(label).toBe('Seeing')
    expect(cells.map(({ text }) => text)).toEqual(['1', '2', '3', '4', '5'])
    expect(cells.map(({ band }) => band)).toEqual(['poor', 'poor', 'fair', 'good', 'good'])
    expect(cells.map(({ from, to }) => [from, to].map((share) => Math.round(share * 210)))).toEqual([
      [0, 20], [20, 80], [80, 140], [140, 200], [200, 210],
    ])
  })
  test.each([
    [[2, 3, 3, 2, 2], 'poor to average, 2 to 3 of 5'],
    [[1, 5, 3, 3, 3], 'very bad to excellent, 1 to 5 of 5'],
    [[4, 4, 4, 4, 4], 'good, 4 of 5'],
  ])('%s reads %s', (values, words) => {
    expect(row(...values).summary).toBe(words)
  })
  test('0 is cloudy, not bad seeing', () => {
    const { cells, summary } = row(0, 2, 3, 0, 2)
    expect(cells[0]).toMatchObject({ text: '', band: 'cloudy' })
    expect(summary).toBe('poor to average, 2 to 3 of 5, cloudy for part of the night')
    expect(row(0, 0, 0, 0, 0).summary).toBe('cloudy, so there is no seeing to give')
    expect(row(0, 0, null, 0, 0).summary).toBe('cloudy, so there is no seeing to give, no forecast for part of the night')
  })
  test('an hour with none is an empty cell, and the words say so', () => {
    const { cells, summary } = row(2, null, 2, 2, 2)
    expect(cells[1]).toMatchObject({ text: '', band: null })
    expect(summary).toBe('poor, 2 of 5, no forecast for part of the night')
  })
  test('a night with none at all has no cells, and says why', () => {
    expect(row()).toEqual({ label: 'Seeing', cells: [], summary: 'No forecast: made up' })
  })
})

test('only whole numbers from 0 to 5 are seeing', () => {
  expect([0, 1, 5].every(isSeeingValue)).toBe(true)
  for (const wrong of [-1, 6, 2.5, '2', null, undefined, NaN, {}]) expect(isSeeingValue(wrong)).toBe(false)
})

test('every reason for none reads on from the label', () => {
  expect(SEEING_NONE.outside).toContain('No seeing forecast here')
  for (const [key, words] of Object.entries(SEEING_NONE)) if (!['outside', 'asking'].includes(key)) expect(words).toMatch(/^No forecast: /)
})
