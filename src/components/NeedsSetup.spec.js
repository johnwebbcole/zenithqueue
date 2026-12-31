import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import NeedsSetup from './NeedsSetup.svelte'

const text = (/** @type {Partial<Record<'hasSite' | 'hasTrees' | 'hasScope' | 'hasFilter', boolean>>} */ has) =>
  render(NeedsSetup, { props: { hasSite: true, hasTrees: true, hasScope: true, hasFilter: true, ...has, to: 'plan tonight' } })
    .body.replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')

const parts = /** @type {const} */ ([
  ['hasSite', 'your site'],
  ['hasTrees', 'your tree line'],
  ['hasScope', 'a scope'],
  ['hasFilter', 'a filter'],
])

/** Every choice of at least one part to be missing. */
const combinations = Array.from({ length: 15 }, (_, i) => parts.filter((__, bit) => (i + 1) & (1 << bit)))

test.each(combinations.map((missing) => ({ missing, names: missing.map(([, name]) => name) })))(
  'names just what is missing: $names',
  ({ missing, names }) => {
    const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]
    const body = text(Object.fromEntries(missing.map(([has]) => [has, false])))
    expect(body).toContain(`To plan tonight, ZenithQueue needs ${list}.`)
  },
)

test('links to the setup page', () => {
  const { body } = render(NeedsSetup, { props: { hasSite: false, hasTrees: true, hasScope: true, to: 'draw a target' } })
  expect(body).toContain('href="#setup"')
  // A screen that works without a filter doesn't ask for one.
  expect(body).not.toContain('a filter')
})
