import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import { measureOverhead } from '../core/overhead.js'
import MeasuredTimes from './MeasuredTimes.svelte'

const none = measureOverhead([])
const some = {
  setupMin: { value: 12.34, nights: 4, why: null },
  gapSec: { value: 14, nights: 2, why: /** @type {const} */ ('few') },
  refocusMin: { value: null, nights: 0, why: /** @type {const} */ ('unclear') },
}

const html = (/** @type {typeof none} */ measured, /** @type {string[]} */ guesses = [], imported = true) =>
  render(MeasuredTimes, { props: { measured, imported, guesses, refocusGuess: [3, 3], onguess: () => {} } }).body
const text = (/** @type {Parameters<typeof html>} */ ...args) =>
  html(...args).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')

test('shows each measured time beside its guess, with its nights', () => {
  const body = text(some)
  expect(body).toContain('Setup at each new target Guess: 10 min. Measured: 12.3 min, from 4 nights.')
  expect(body).toContain('Guess: 8% of the exposure. Measured: 14 s, from 2 nights. That is too few, so the guess stays.')
  expect(body).toContain('Guess: 3 min. No refocus could be told apart')
})

test('only a time that is in use can go back to its guess', () => {
  expect(html(some).match(/type="checkbox"/g)).toHaveLength(1)
  expect(html(some)).not.toContain(' checked')
  expect(html(some, ['setupMin'])).toContain(' checked')
})

test('says what to do when nothing is measured', () => {
  expect(text(none, [], false)).toContain('Import your hours first.')
  expect(text(none)).toContain('import it again.')
})

test('makes sense with no scope to give a refocus time', () => {
  const props = { measured: none, imported: false, guesses: [], refocusGuess: [], onguess: () => {} }
  const body = render(MeasuredTimes, { props }).body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
  expect(body).toContain('Each refocus Guess: the time you give each scope.')
  expect(body).not.toMatch(/Guess: min/)
})
