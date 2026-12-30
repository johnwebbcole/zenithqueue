import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import ExposureFields from './ExposureFields.svelte'

const html = (/** @type {object} */ props) => render(ExposureFields, { props }).body

test('says where a drop that wasn’t typed came from, and ties it to the field', () => {
  const body = html({ dropC: 8, dropNote: 'From the forecast, fetched 2 hours ago' })
  const id = body.match(/aria-describedby="([^"]+)"/)?.[1]
  expect(id).toBeTruthy()
  expect(body).toContain(`id="${id}"`)
  expect(body).toContain('From the forecast, fetched 2 hours ago')
  expect(body).toContain('value="8"')
})

test('has no note for a typed drop, or without a drop', () => {
  expect(html({ dropC: 3 })).not.toContain('aria-describedby')
  expect(html({ subSec: 300, dropNote: 'No forecast' })).not.toContain('No forecast')
})
