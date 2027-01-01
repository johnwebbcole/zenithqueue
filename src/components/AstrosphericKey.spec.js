import { render } from 'svelte/server'
import { describe, expect, test } from 'vitest'
import AstrosphericKey from './AstrosphericKey.svelte'

const noop = () => {}
/** @type {import('../forecast.svelte.js').ShownOwn & { on: boolean }} */
const none = { on: true, saved: false, failure: null, say: '', asking: false, used: false }
const html = (/** @type {Partial<typeof none> & { away?: boolean, onretry?: () => void }} */ shown = {}) =>
  render(AstrosphericKey, { props: { ...none, onretry: noop, ...shown, onkey: () => true, onforget: noop } }).body
const text = (/** @type {Parameters<typeof html>[0]} */ shown = {}) =>
  html(shown)
    .replace(/<!--.*?-->/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')

test('with no key, offers a hidden field and says what goes where and where the key is kept', () => {
  expect(html()).toMatch(/<input[^>]*type="password"[^>]*autocomplete="off"/)
  // With a name, a form can put it in an address.
  expect(html()).not.toMatch(/<input[^>]* (name|value)=/)
  expect(text()).toContain('Save key')
  expect(text()).not.toContain('Remove key')
  expect(text()).toContain('It gets your key and your position, rounded to about 10 km, and nothing else about your site.')
  expect(text()).toContain('The key is kept in this browser, and is in no backup. Anyone who can use this browser profile could find it.')
})

test('a saved key shows only as saved, and can be removed', () => {
  expect(text({ saved: true })).toContain('Key saved.')
  expect(text({ saved: true })).toContain('Remove key')
  expect(html({ saved: true })).not.toContain('<input')
  expect(text({ saved: true, used: true })).toContain('Hourly forecast by Astrospheric')
})

test('a key it didn’t accept can be corrected or removed', () => {
  const shown = { saved: true, failure: /** @type {const} */ ('refused'), say: 'Invalid <b>key</b>' }
  expect(text(shown)).toContain('Astrospheric didn’t accept this key.')
  expect(html(shown)).toContain('Invalid &lt;b>key')
  expect(html(shown)).toContain('type="password"')
  expect(text(shown)).toContain('Save key')
  expect(text(shown)).toContain('Remove key')
  expect(text(shown)).not.toContain('Ask Astrospheric again')
})

test.each([
  ['connection', 'couldn’t be reached', true],
  ['answer', 'sent no usable answer', true],
  ['credits', 'no credits left', false],
  ['busy', 'no more requests for now', false],
  ['outside', 'doesn’t cover this place. It covers North America, Greenland, Iceland, Ireland and the UK.', false],
])('%s says why, that the free services fill in, and offers only what could help', (failure, why, again) => {
  const shown = text({ saved: true, failure: /** @type {any} */ (failure) })
  expect(shown).toContain(why)
  expect(shown).toContain('free services fill the rows')
  expect(shown.includes('Ask Astrospheric again')).toBe(again)
})

describe('away from the forecast’s own choice', () => {
  const away = { away: true, onretry: undefined }

  test('takes a key with the forecast off, and says what turns it on', () => {
    expect(html({ on: false })).not.toContain('type="password"')
    expect(html({ ...away, on: false })).toContain('type="password"')
    expect(text({ ...away, on: false })).toContain('To use a key, turn on Use a cloud and temperature forecast , on Tonight')
    expect(text({ ...away, on: false, saved: true })).toContain('Until then, nothing is sent.')
    expect(html({ ...away, on: false, saved: true })).not.toContain('type="password"')
  })

  test('with the forecast on, says when a new key is tried', () => {
    expect(text({ ...away, saved: true })).toContain('It is first tried when you open a target’s chart.')
    expect(text({ ...away, saved: true, used: true })).not.toContain('first tried')
    expect(text({ ...away, saved: true })).not.toContain('nothing is sent')
  })

  test('offers no try that would do nothing', () => {
    const shown = text({ ...away, saved: true, failure: 'connection' })
    expect(shown).toContain('couldn’t be reached. The app asks again within the hour.')
    expect(shown).not.toMatch(/try again|Ask Astrospheric again/i)
  })
})
