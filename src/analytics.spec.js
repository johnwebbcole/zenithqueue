import { expect, test, vi } from 'vitest'
import { countVisit } from './analytics.js'

/** A visit to the published app, in an ordinary browser. Everything here is made up. */
function visit(changes = {}) {
  const page = Object.assign(new EventTarget(), {
    location: new URL('https://zenithqueue.example/#targets?date=2027-01-05'),
    navigator: { language: 'en-US', webdriver: false, doNotTrack: null },
    screen: { width: 390, height: 844 },
    document: { readyState: 'loading', referrer: '' },
  })
  const send = vi.fn(async () => new Response())
  return { measurementId: 'G-MADEUP0001', production: true, page, send, ...changes }
}

const load = (/** @type {EventTarget} */ page) => page.dispatchEvent(new Event('load'))

test('sends one request, once the page has loaded, with nothing else attached', () => {
  const made = visit()
  countVisit(made)
  expect(made.send).not.toHaveBeenCalled()
  load(made.page)
  load(made.page)
  expect(made.send).toHaveBeenCalledTimes(1)
  expect(made.send).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/www\.google-analytics\.com\/g\/collect\?/), {
    method: 'POST',
    mode: 'no-cors',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    keepalive: true,
  })
})

test('sends at once from a page that has loaded already', () => {
  const made = visit()
  made.page.document.readyState = 'complete'
  countVisit(made)
  expect(made.send).toHaveBeenCalledTimes(1)
})

test('reads the page’s address at the start, not when it sends', () => {
  const made = visit()
  countVisit(made)
  made.page.location = new URL('https://zenithqueue.example/elsewhere')
  load(made.page)
  const [address] = /** @type {[string]} */ (/** @type {unknown} */ (made.send.mock.calls[0]))
  expect(new URL(address).searchParams.get('dl')).toBe('https://zenithqueue.example/')
})

test.each([
  ['no ID', { measurementId: undefined }],
  ['an ID that isn’t one', { measurementId: 'UA-1' }],
  ['a development build', { production: false }],
])('sends nothing with %s', (_, change) => {
  const made = visit(change)
  countVisit(made)
  load(made.page)
  expect(made.send).not.toHaveBeenCalled()
})

test('sends nothing when the browser asks not to be tracked', () => {
  const made = visit()
  Object.assign(made.page.navigator, { globalPrivacyControl: true })
  countVisit(made)
  load(made.page)
  expect(made.send).not.toHaveBeenCalled()
})

test.each([
  ['is refused later', () => Promise.reject(new TypeError('Failed to fetch'))],
  [
    'can’t be made at all',
    () => {
      throw new TypeError('blocked')
    },
  ],
])('a request that %s throws nothing', async (_, fail) => {
  const made = visit({ send: vi.fn(fail) })
  made.page.document.readyState = 'complete'
  expect(() => countVisit(made)).not.toThrow()
  // A rejection nothing handled would fail the run.
  await new Promise((done) => setTimeout(done, 0))
})
