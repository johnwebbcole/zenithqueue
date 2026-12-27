import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import ImageCredits from './ImageCredits.svelte'

test('leads from the picture credits to the credits page', () => {
  const credits = [{ name: 'A survey', credit: 'By someone.', license: 'CC BY 4.0' }]
  expect(render(ImageCredits, { props: { credits } }).body).toContain('href="#credits"')
})

test('shows nothing when there are no pictures', () => {
  expect(render(ImageCredits, { props: { credits: [] } }).body).not.toContain('#credits')
})
