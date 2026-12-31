import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import SkyRows from './SkyRows.svelte'

/** @type {import('../core/forecast.js').SkyRow[]} */
const rows = [
  {
    label: 'Cloud',
    cells: [
      { from: 0, to: 0.05, text: '5', band: 'good' },
      { from: 0.05, to: 0.5, text: '40', band: 'fair' },
      { from: 0.5, to: 0.95, text: '', band: null },
      { from: 0.95, to: 1, text: '100', band: 'poor' },
    ],
    summary: '5 to 100%, no forecast for part of the night',
  },
  { label: 'Transparency', cells: [], summary: 'No forecast: haze ends about 5 days after it is fetched' },
]
const show = (width = 312, shown = rows) => {
  const { body } = render(SkyRows, { props: { rows: shown, width } })
  const cells = [...body.matchAll(/<span class="cell ([a-z]*)[^"]*" style="([^"]*)"[^>]*>([^<]*)</g)]
  return { body, cells: cells.map(([, band, style, text]) => ({ band, style, text })) }
}
/** What a screen reader gets, and what is on screen beside the shades. */
const words = (/** @type {string} */ body) =>
  body
    .replace(/<!--.*?-->/g, '')
    .replace(/<div class="strip[\s\S]*?<\/div>/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')

test('each row is said in words, apart from its shades', () => {
  const { body } = show()
  expect(words(body)).toContain('Cloud 5 to 100%, no forecast for part of the night')
  expect(words(body)).toContain('Transparency No forecast: haze ends about 5 days after it is fetched')
  expect(body).toMatch(/<div class="strip[^>]*aria-hidden="true"/)
})

test('a cell spans its share of the night, with a shade, and an hour with no forecast has neither shade nor number', () => {
  const { cells } = show()
  expect(cells.map(({ band }) => band)).toEqual(['good', 'fair', 'none', 'poor'])
  expect(cells[1]?.style).toMatch(/left: 5%; width: 45%/)
  expect(cells[2]?.text).toBe('')
})

test('an hour whose seeing clouds hide has a look of its own', () => {
  /** @type {typeof rows} */
  const seeing = [{ label: 'Seeing', cells: [{ from: 0, to: 0.5, text: '', band: 'cloudy' }, { from: 0.5, to: 1, text: '2', band: 'poor' }], summary: '' }]
  expect(show(312, seeing).cells.map(({ band, text }) => [band, text])).toEqual([['cloudy', ''], ['poor', '2']])
})

test('a number with no room is left out', () => {
  expect(show(312).cells.map(({ text }) => text)).toEqual(['5', '40', '', ''])
  expect(show(800).cells.map(({ text }) => text)).toEqual(['5', '40', '', '100'])
})

test('a row with no forecast has no strip, and any number of rows can be shown', () => {
  expect(show().body.match(/class="strip/g)).toHaveLength(1)
  expect(show(312, [...rows, { label: 'Another', cells: [], summary: 'made up' }]).body.match(/data-sky=/g)).toHaveLength(3)
  expect(show(312, []).body).not.toContain('data-sky')
})
