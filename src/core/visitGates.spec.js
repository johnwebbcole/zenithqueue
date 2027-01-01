import { expect, test } from 'vitest'
import { visitMayBeReported } from './visitGates.js'

/** A visit to the published app, in an ordinary browser. */
const visit = {
  production: true,
  location: { protocol: 'https:', hostname: 'zenithqueue.example' },
  navigator: { webdriver: false, doNotTrack: null, globalPrivacyControl: false },
}

test('a visit to the published app may be reported', () => {
  expect(visitMayBeReported(visit)).toBe(true)
  // Some browsers have none of these, and Firefox says "unspecified".
  expect(visitMayBeReported({ ...visit, navigator: {} })).toBe(true)
  expect(visitMayBeReported({ ...visit, navigator: { doNotTrack: 'unspecified' } })).toBe(true)
  expect(visitMayBeReported({ ...visit, navigator: { doNotTrack: '0' } })).toBe(true)
})

test.each([
  ['a development build', { production: false }],
  ['a page that isn’t secure', { location: { protocol: 'http:', hostname: 'zenithqueue.example' } }],
  ['a native app’s own scheme', { location: { protocol: 'tauri:', hostname: 'app.example' } }],
  ['a native app on Android', { location: { protocol: 'https:', hostname: 'tauri.localhost' } }],
  ['localhost', { location: { protocol: 'https:', hostname: 'localhost' } }],
  ['this machine by number', { location: { protocol: 'https:', hostname: '127.0.0.1' } }],
  ['this machine by its IPv6 number', { location: { protocol: 'https:', hostname: '[::1]' } }],
  ['an automated browser', { navigator: { webdriver: true } }],
  ['Do Not Track', { navigator: { doNotTrack: '1' } }],
  ['Do Not Track in an old Firefox', { navigator: { doNotTrack: 'yes' } }],
  ['Global Privacy Control', { navigator: { globalPrivacyControl: true } }],
])('%s alone stops it', (_, change) => {
  expect(visitMayBeReported({ ...visit, ...change })).toBe(false)
})
