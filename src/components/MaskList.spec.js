import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import MaskList from './MaskList.svelte'

const noop = () => {}
const points = [{ az: 0, alt: 10 }]
const masks = [
  { id: 'mask-1', name: 'Summer', points },
  { id: 'mask-2', name: 'Winter', points },
]

test('lists each mask with the one in use checked, and ways to rename or remove it', () => {
  const { body } = render(MaskList, {
    props: { masks, chosenId: 'mask-2', onchoose: noop, onrename: noop, onremove: noop },
  })
  expect(body).toContain('Summer')
  expect(body).toMatch(/value="mask-2"[^>]*checked/)
  expect(body).not.toMatch(/value="mask-1"[^>]*checked/)
  expect(body).toContain('aria-label="Rename Summer"')
  expect(body).toContain('aria-label="Remove Winter"')
})
