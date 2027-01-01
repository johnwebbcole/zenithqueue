import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { startErrorReporting } from './errorReporting.js'

/** Made up. No test here reaches the network: `fetch` is replaced, and keeps what it was given. */
const DSN = 'https://0123456789abcdef0123456789abcdef@o1.ingest.example.invalid/2'
const RELEASE = 'zenithqueue@0.1.7+a1b2c3d'
const SCRIPT = 'https://zenithqueue.example/assets/index-x.js'
const AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'
const visit = {
  production: true,
  location: { protocol: 'https:', hostname: 'zenithqueue.example' },
  navigator: {},
}

/** @type {{ url: string, init: RequestInit }[]} */
let requests
/** @type {EventTarget} */
let page
/** @type {(() => void)[]} */
let waiting
/** @type {() => Response} */
let answer

beforeEach(() => {
  requests = []
  page = new EventTarget()
  waiting = []
  answer = () => new Response('{}')
  vi.stubGlobal('fetch', async (/** @type {string} */ url, /** @type {RequestInit} */ init) => {
    requests.push({ url, init })
    return answer()
  })
})
afterEach(() => vi.unstubAllGlobals())

/** @param {Partial<import('./errorReporting.js').Options>} [change] */
const start = (change) =>
  startErrorReporting({
    dsn: DSN,
    release: RELEASE,
    environment: 'production',
    visit,
    userAgent: AGENT,
    page,
    afterFirstFrame: (run) => waiting.push(run),
    ...change,
  })

const settle = () => new Promise((done) => setTimeout(done, 50))

/** Draw the first frame, and wait for the SDK to load and send. */
async function draw() {
  for (const run of waiting.splice(0)) run()
  await import('@sentry/browser')
  await settle()
}

/** @param {unknown} error */
const fail = (error) => page.dispatchEvent(Object.assign(new Event('error'), { error }))
/** @param {unknown} reason */
const refuse = (reason) => page.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason }))

/**
 * @template {Error} E
 * @param {E} error
 * @returns {E} with a trace as Chrome writes it, in the app's built script
 */
function inApp(error) {
  error.stack = `${error.name}: ${error.message}\n    at Planner.plan (${SCRIPT}:2:120)\n    at render (${SCRIPT}:2:4410)`
  return error
}

/** @returns {any[]} the first request's three lines: the envelope's header, the item's, and the event */
const envelope = () =>
  String(requests[0]?.init.body)
    .split('\n')
    .map((line) => JSON.parse(line))

describe('what is sent', () => {
  test('the whole request holds only what is on the list', async () => {
    start()
    await draw()
    fail(inApp(new TypeError('Failed to fetch')))
    await settle()

    expect(requests).toHaveLength(1)
    expect(requests[0]?.url).toMatch(
      /^https:\/\/o1\.ingest\.example\.invalid\/api\/2\/envelope\/\?sentry_version=7&sentry_key=0123456789abcdef0123456789abcdef&sentry_client=sentry\.javascript\.browser%2F[\d.]+$/,
    )
    const { body, ...init } = /** @type {RequestInit} */ (requests[0]?.init)
    expect(init).toEqual({ method: 'POST', keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer', headers: undefined })
    expect(String(body).split('\n')).toHaveLength(3)

    const version = expect.stringMatching(/^[\d.]+$/)
    const sdk = { name: 'sentry.javascript.browser', version }
    const id = expect.stringMatching(/^[0-9a-f]{32}$/)
    const [header, item, event] = envelope()
    expect(header).toEqual({ event_id: id, sent_at: expect.stringMatching(/^[\dT:.-]+Z$/), sdk })
    expect(item).toEqual({ type: 'event' })
    expect(event).toEqual({
      event_id: id,
      timestamp: expect.any(Number),
      platform: 'javascript',
      level: 'error',
      release: RELEASE,
      environment: 'production',
      contexts: { browser: { name: 'Chrome', version: '143' } },
      exception: {
        values: [
          {
            type: 'TypeError',
            value: 'Failed to fetch',
            stacktrace: {
              frames: [
                { filename: 'app:///assets/index-x.js', function: 'render', lineno: 2, colno: 4410 },
                { filename: 'app:///assets/index-x.js', function: 'Planner.plan', lineno: 2, colno: 120 },
              ],
            },
          },
        ],
      },
      sdk: {
        ...sdk,
        integrations: [],
        packages: [{ name: 'npm:@sentry/browser', version }],
        // Tells Sentry not to take the sender's internet address from the request.
        settings: { infer_ip: 'never' },
      },
    })
  })

  // Downtown Chicago, with a made-up name and key.
  const SECRET = /41\.9|87\.6|41\.88|smith|yard|chicago|latitude|open-meteo|KEYabcdef|m42/i
  const address = 'https://api.open-meteo.com/v1/forecast?latitude=41.9&longitude=-87.6'
  const cause = Object.assign(inApp(new Error('Smith Yard at 41.88, -87.63')), { site: { lat: 41.88 } })

  test.each([
    ['a message', () => fail(inApp(new Error(`Cannot load ${address}`))), 1],
    ['a chain of causes', () => fail(inApp(new Error('Cannot load', { cause: inApp(new TypeError(address, { cause })) }))), 3],
    ['several errors in one', () => refuse(new AggregateError([cause, inApp(new RangeError(address))], 'Smith Yard')), 3],
    ['a cause that isn’t an error', () => fail(inApp(new Error('Cannot load', { cause: { lat: 41.88, name: 'Smith Yard' } }))), 1],
    ['fields added to an error', () => fail(Object.assign(inApp(new Error('Cannot load')), { lat: 41.88, key: 'KEYabcdef' })), 1],
    ['a name given to an error', () => fail(inApp(Object.assign(new Error('Cannot load'), { name: 'SmithYardError' }))), 1],
    ['rejected text', () => refuse('Smith Yard at 41.88, -87.63'), 1],
    ['a rejected object', () => refuse({ lat: 41.88, lon: -87.63, smithYard: 'KEYabcdef' }), 1],
    ['a rejected object holding an error', () => refuse({ error: cause }), 1],
    ['a rejected response', () => refuse(new Response(address)), 1],
    ['a rejected event', () => refuse(Object.assign(new Event('smith'), { detail: address })), 1],
    ['a rejection with nothing', () => refuse(undefined), 1],
  ])('%s gives nothing away', async (_, happen, errors) => {
    start()
    await draw()
    happen()
    await settle()
    expect(requests).toHaveLength(1)
    expect(requests[0]?.url + JSON.stringify(requests[0]?.init)).not.toMatch(SECRET)
    expect(envelope()[2].exception.values).toHaveLength(errors)
  })
})

describe('when it is sent', () => {
  test('nothing is loaded before the first frame, and early errors are then sent once each', async () => {
    const report = vi.fn()
    const connect = vi.fn(async () => report)
    start({ connect })
    const [first, second, late] = [new Error('1'), new Error('2'), new Error('3')]
    fail(first)
    refuse(second)
    await settle()
    expect(connect).not.toHaveBeenCalled()

    await draw()
    expect(connect).toHaveBeenCalledOnce()
    expect(report.mock.calls).toEqual([[first], [second]])
    fail(late)
    expect(report.mock.calls).toEqual([[first], [second], [late]])
  })

  test('a loop of errors sends no more than 10, before the first frame or after it', async () => {
    start()
    for (let i = 0; i < 50; i++) fail(inApp(new Error('Failed')))
    await draw()
    for (let i = 0; i < 50; i++) fail(inApp(new Error('Failed')))
    await settle()
    expect(requests).toHaveLength(10)
  })

  test('errors that aren’t the app’s don’t count toward the 10', async () => {
    start()
    await draw()
    for (let i = 0; i < 20; i++) {
      const foreign = new Error('Failed')
      foreign.stack = 'Error: Failed\n    at inject (chrome-extension://smith/content.js:1:1)'
      fail(foreign)
    }
    fail(inApp(new Error('Failed')))
    await settle()
    expect(requests).toHaveLength(1)
  })

  test('an error event that holds no error is passed over, such as another site’s script', async () => {
    start()
    await draw()
    fail(null)
    fail(undefined)
    await settle()
    expect(requests).toEqual([])
  })

  test.each([
    ['there is no DSN', { dsn: '' }],
    ['the DSN isn’t set', { dsn: undefined }],
    ['the person asked not to be tracked', { visit: { ...visit, navigator: { doNotTrack: '1' } } }],
    ['it is a development build', { visit: { ...visit, production: false } }],
  ])('nothing is heard, loaded or sent when %s', async (_, change) => {
    const connect = vi.fn()
    const listen = vi.spyOn(page, 'addEventListener')
    start({ ...change, connect })
    fail(new Error('Failed'))
    await draw()
    expect(listen).not.toHaveBeenCalled()
    expect(connect).not.toHaveBeenCalled()
    expect(requests).toEqual([])
  })

  test('with no connection the report is dropped, and causes no error of its own', async () => {
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    answer = () => {
      throw new TypeError('Failed to fetch')
    }
    start()
    await draw()
    fail(inApp(new Error('Failed')))
    await settle()
    expect(requests).toHaveLength(1)
    answer = () => new Response('{}')
    await settle()
    process.off('unhandledRejection', unhandled)
    expect(requests).toHaveLength(1)
    expect(unhandled).not.toHaveBeenCalled()
  })

  test('when the SDK can’t be loaded, it stops listening', async () => {
    const stop = vi.spyOn(page, 'removeEventListener')
    start({ connect: () => Promise.reject(new TypeError('Failed to fetch')) })
    fail(new Error('Failed'))
    await draw()
    expect(stop.mock.calls.map(([type]) => type).sort()).toEqual(['error', 'unhandledrejection'])
    expect(requests).toEqual([])
  })
})
