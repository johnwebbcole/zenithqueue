import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import SaveMask from './SaveMask.svelte'

test('offers to save the mask as a file, naming it', () => {
  const { body } = render(SaveMask, { props: { name: 'Back fence', points: [{ az: 0, alt: 10 }] } })
  expect(body).toMatch(/<button[^>]*aria-label="Save as a file: Back fence"[^>]*>Save as a file<\/button>/)
  expect(body).not.toContain('Saved ')
})
