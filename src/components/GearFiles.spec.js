import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import { exampleGear } from '../core/settings.js'
import GearFiles from './GearFiles.svelte'

const html = (/** @type {import('../core/settings.js').Gear} */ gear) =>
  render(GearFiles, { props: { gear, onload: () => {} } }).body

test('with no gear, offers a file or the example, and nothing to save', () => {
  const body = html({ rigs: [], filters: [] })
  expect(body).toContain('Load gear from a file')
  expect(body).toContain('Load example gear')
  expect(body).not.toContain('Save gear to a file')
})

test('offers to save as soon as there is a scope or a filter', () => {
  expect(html({ ...exampleGear(), filters: [] })).toContain('Save gear to a file')
  expect(html({ ...exampleGear(), rigs: [] })).toContain('Save gear to a file')
})
