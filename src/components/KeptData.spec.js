import { render } from 'svelte/server'
import { expect, it } from 'vitest'
import KeptData from './KeptData.svelte'

const text = (/** @type {boolean | null} */ kept) =>
  render(KeptData, { props: { kept } }).body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()

it('shows nothing where the browser can’t say', () => {
  expect(text(null)).toBe('')
})
it('says when the browser has agreed', () => {
  expect(text(true)).toContain('has agreed to keep')
  expect(text(true)).not.toContain('home screen')
})
it('says to add the app to the home screen when it hasn’t', () => {
  expect(text(false)).toContain('hasn’t agreed to keep')
  expect(text(false)).toContain('home screen')
})
