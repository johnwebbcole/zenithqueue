import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import { CREDITS } from '../data/credits.js'
import CreditsScreen from './CreditsScreen.svelte'

/** The page's words, as read. */
const words = (/** @type {string} */ body) =>
  body
    .replace(/<!--.*?-->/gs, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')

test('shows every source with its credit line, what it gives, and its links', () => {
  const { body } = render(CreditsScreen)
  const text = words(body)
  for (const { name, gives, credit, links, licenses, checked } of CREDITS) {
    expect(body).toContain(checked)
    for (const line of [name, gives, ...credit]) expect(text).toContain(words(escape(line)))
    for (const { url } of [...links, ...licenses]) expect(body).toContain(`href="${url.replaceAll('&', '&amp;')}"`)
  }
})

test('says who it works with, that neither made or endorses it, and that it is free', () => {
  const text = words(render(CreditsScreen).body)
  expect(text).toContain('works with the ASIAIR app and reads Observer Pro horizon files')
  expect(text).toContain('Neither ZWO nor the maker of Observer Pro made or endorses it')
  expect(text).toContain('free, with no purchases or ads')
})

test('says the pack has no separate download yet, rather than naming one', () => {
  const text = words(render(CreditsScreen).body)
  expect(text).toContain('not yet offered as a separate download')
})

/** As Svelte writes text into HTML. */
function escape(/** @type {string} */ text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
}
