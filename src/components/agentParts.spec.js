import { render } from 'svelte/server'
import { expect, test } from 'vitest'
import AgentAccess from './AgentAccess.svelte'
import AgentNotice from './AgentNotice.svelte'

const noop = () => {}
const plain = (/** @type {string} */ html) =>
  html
    .replace(/<!--.*?-->/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
const access = (/** @type {{ on: boolean, refused?: boolean }} */ { on, refused = false }) =>
  render(AgentAccess, { props: { on, refused, onchange: noop } }).body
const notice = (/** @type {string[]} */ ...texts) =>
  render(AgentNotice, { props: { changes: texts.map((text) => ({ text })), onundo: noop, ondismiss: noop } }).body

test('the switch says what an agent can do and work out, on or off (D-48)', () => {
  expect(access({ on: false })).not.toMatch(/ checked/)
  expect(access({ on: true })).toMatch(/ checked/)
  for (const on of [true, false]) {
    const text = plain(access({ on }))
    expect(text).toContain('Let an AI agent use this app')
    expect(text).toContain('change your site, scopes and filters')
    expect(text).toContain('may go to the company that runs it')
    expect(text).toContain('No tool gives it your site’s position or your tree line.')
    expect(text).toContain('roughly where you are, to about 10 km from one night and about 1 km from many')
    expect(text).toContain('a hint of your trees')
    expect(text).toContain('may still see what is on screen')
  }
})

test('says so when the browser wouldn’t take the tools', () => {
  expect(plain(access({ on: true }))).not.toContain('wouldn’t take')
  expect(plain(access({ on: true, refused: true }))).toContain('This browser wouldn’t take some of the tools')
})

test('the notice says the last change, how many came before it, and offers Undo', () => {
  expect(plain(notice()).trim()).toBe('')
  expect(notice()).not.toContain('<button')
  expect(plain(notice('An agent added the scope A'))).not.toContain('earlier')
  const two = notice('An agent added the scope A', 'An agent added the scope B')
  expect(plain(two)).toContain('An agent added the scope B and 1 earlier change')
  expect(two).toContain('aria-label="Undo: An agent added the scope B"')
})
