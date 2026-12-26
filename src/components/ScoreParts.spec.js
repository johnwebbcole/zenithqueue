import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import ScoreParts from './ScoreParts.svelte'

const text = (/** @type {boolean} */ rated) => {
  const parts = { clearTime: 30, frameFit: 21.76, signal: 12.5, altitude: 0, project: 10 }
  const { body } = render(ScoreParts, { props: { score: { total: 74.26, parts, rated } } })
  return body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
}

test('shows all five parts, each with the most it can earn', () => {
  const body = text(true)
  expect(body).toMatch(/Clear time 30 of 30/)
  expect(body).toMatch(/Fit in the frame 21\.8 of 25/)
  expect(body).toMatch(/Signal in the filter 12\.5 of 25/)
  expect(body).toMatch(/Altitude 0 of 10/)
  expect(body).toMatch(/Unfinished project 10 of 10/)
})

test('says when the signal is not rated', () => {
  expect(text(false)).toMatch(/Signal in the filter not rated 12\.5 of 25/)
  expect(text(true)).not.toContain('not rated')
})
