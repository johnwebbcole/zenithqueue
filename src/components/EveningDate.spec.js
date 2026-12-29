import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import EveningDate from './EveningDate.svelte'

const buttons = (/** @type {string} */ date) =>
  [...render(EveningDate, { props: { date, tonight: '2026-12-28', onchange: () => {} } }).body.matchAll(/<button[^>]*>([^<]*)</g)].map(
    (match) => match[1],
  )

test('steps a night either way, and offers tonight only from another date', () => {
  expect(buttons('2026-12-28')).toEqual(['Previous night', 'Next night'])
  expect(buttons('2027-01-08')).toEqual(['Previous night', 'Next night', 'Tonight'])
})
