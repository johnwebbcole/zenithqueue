import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import { examplePack } from '../core/fixtures/pack.js'
import { toPack } from '../core/pack.js'
import PreviewSave from './PreviewSave.svelte'

const pack = /** @type {import('../core/pack.js').Pack} */ (toPack(examplePack))
const all = new Map(Object.entries(pack.images).map(([name, { bytes = 0 }]) => [name, bytes]))

const text = (/** @type {Partial<import('svelte').ComponentProps<typeof PreviewSave>>} */ props) => {
  const defaults = { offered: pack, saved: null, sizes: new Map(), status: /** @type {const} */ ('idle'), failure: /** @type {const} */ ('connection'), onsave() {} }
  return render(PreviewSave, { props: { ...defaults, ...props } }).body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
}

test('shows nothing where there are no pictures', () => {
  expect(text({ offered: null }).replace(/ /g, '')).toBe('')
})

test('gives the size before saving', () => {
  expect(text({})).toContain('Save pictures for use without a connection (0.1 MB)')
})

test('counts what has arrived', () => {
  const sizes = new Map([['images/neb-hoo.webp', 3000]])
  expect(text({ status: 'saving', sizes })).toContain('Saving previews: 1 of 3')
})

test('says when they are saved, with no connection too', () => {
  expect(text({ offered: null, saved: pack, sizes: all })).toContain('Saved')
})

test.each([
  ['connection', 'Check the connection'],
  ['full', 'no more room'],
  ['refused', 'wouldn’t store'],
])('says what stopped a save (%s), and offers a retry', (failure, says) => {
  const body = text({ status: 'failed', failure: /** @type {import('../core/saveFailure.js').Failure} */ (failure) })
  expect(body).toContain(says)
  expect(body).toContain('Try again')
})

test('blames the connection only for the connection', () => {
  for (const failure of /** @type {const} */ (['full', 'refused'])) {
    expect(text({ status: 'failed', failure })).not.toContain('Check the connection')
  }
})
