import { describe, expect, test } from 'vitest'
import { browserOf, cleanMessage, cleanReport, releaseName } from './errorReport.js'

// The site is downtown Chicago, and everything else that looks personal is made up.
const SCRIPT = 'https://zenithqueue.example/assets/index-Ab_1-x.js'
const FRAMES = [
  { filename: SCRIPT, function: 'render', lineno: 2, colno: 4410, in_app: true },
  { filename: SCRIPT, function: 'Planner.plan', lineno: 2, colno: 120, in_app: true },
]
const event = {
  event_id: '0123456789abcdef0123456789abcdef',
  timestamp: 1798836725.5,
  platform: 'javascript',
  level: 'error',
  release: 'zenithqueue@0.1.7+a1b2c3d',
  environment: 'production',
  contexts: { browser: { name: 'Safari', version: '27' } },
  exception: { values: [{ type: 'TypeError', value: 'Failed to fetch', stacktrace: { frames: FRAMES } }] },
}

/** @param {unknown[]} values  the errors in the chain */
const withErrors = (...values) => ({ ...event, exception: { values } })
/** @param {unknown[]} frames */
const withFrames = (...frames) => withErrors({ type: 'TypeError', value: 'Failed to fetch', stacktrace: { frames } })

describe('cleanReport', () => {
  test('an ordinary TypeError keeps its type, its words and its frames', () => {
    const value = "Cannot read properties of undefined (reading 'lat')"
    expect(cleanReport(withErrors({ type: 'TypeError', value, stacktrace: { frames: FRAMES } }))).toEqual({
      event_id: event.event_id,
      timestamp: event.timestamp,
      platform: 'javascript',
      level: 'error',
      release: event.release,
      environment: 'production',
      contexts: { browser: { name: 'Safari', version: '27' } },
      exception: {
        values: [
          {
            type: 'TypeError',
            value: 'Cannot read properties of undefined (reading [removed])',
            stacktrace: {
              frames: [
                { filename: 'app:///assets/index-Ab_1-x.js', function: 'render', lineno: 2, colno: 4410 },
                { filename: 'app:///assets/index-Ab_1-x.js', function: 'Planner.plan', lineno: 2, colno: 120 },
              ],
            },
          },
        ],
      },
    })
  })

  test.each([
    ['an Open-Meteo address', 'Failed to fetch https://api.open-meteo.com/v1/forecast?latitude=41.9&longitude=-87.6&hourly=cloud_cover'],
    ['a Canada weather address', 'Failed to fetch https://geo.weather.gc.ca/geomet?SERVICE=WMS&BBOX=41.8,-87.7,42.0,-87.5'],
    ['a host alone', 'Failed to fetch (api.open-meteo.com)'],
    ['a position', 'The site 41.88, -87.63 is invalid'],
    ['a position with no space', 'site=41.88,-87.63'],
    ['a position in degrees', 'Chicago at 41°52′N 87°37′W'],
    ['a tree line row', 'Line 7 is not a "direction,altitude" pair: 187 24.5 Smith oak'],
    ['a tree line row with no quotes', 'Cannot read 187,24.5;188,31'],
    ['a quoted file name', 'Couldn’t import “Smith Yard.hzn”'],
    ['a file name with no quotes', 'Couldn’t import Smith Yard.hzn'],
    ['a snippet of a file, with quotes inside', 'Unexpected token \'S\', ..."name": "x"Smith Yard"... is not valid JSON'],
    ['a quote that never ends', 'Unexpected token in "Smith Yard, Chicago'],
    ['an address in the app', 'Cannot open #targets/m42?date=2027-01-05&scope=smith'],
    ['a time zone', 'Invalid time zone specified: America/Chicago'],
    ['a time zone of one word', 'Invalid time zone specified: Japan'],
    ['an Astrospheric key', 'The key AbCdEf-GhIjKl-MnOpQr is invalid'],
    ['a key of letters alone', 'The key AbCdEfGhIjKlMnOpQr is invalid'],
    ['names of settings', 'Object captured as exception with keys: smithYard, chicago'],
    ['numbers in another script', 'The site ٤١ is invalid'],
    ['an email address', 'smith@example.com is invalid'],
  ])('%s in a message is not sent', (_, value) => {
    const sent = JSON.stringify(cleanReport(withErrors({ type: 'Error', value }))?.exception)
    expect(sent).toContain('[removed]')
    expect(sent).not.toMatch(
      /41|87|42\b|24\.5|188|٤١|open-meteo|weather\.|http|geomet|smith|yard|oak|chicago|japan|america|hzn|targets|m42|2027|scope|AbCd|GhIj|MnOp|example/i,
    )
  })

  test('nothing outside the list is sent', () => {
    const clean = cleanReport({
      ...event,
      message: 'secret',
      logentry: { message: 'secret' },
      request: { url: 'https://zenithqueue.example/#targets/m42?secret', headers: { Referer: 'secret', 'User-Agent': 'secret' } },
      user: { ip_address: 'secret' },
      tags: { site: 'secret' },
      extra: { __serialized__: { lat: 'secret' } },
      breadcrumbs: [{ message: 'secret' }],
      server_name: 'secret',
      transaction: 'secret',
      fingerprint: ['secret'],
      debug_meta: { images: ['secret'] },
      sdkProcessingMetadata: { secret: 'secret' },
      somethingNew: 'secret',
      contexts: { ...event.contexts, culture: { timezone: 'secret' }, trace: { trace_id: 'secret' } },
      exception: {
        secret: 'secret',
        values: [
          {
            type: 'TypeError',
            value: 'Failed to fetch',
            module: 'secret',
            mechanism: { data: 'secret' },
            stacktrace: { secret: 'secret', frames: [{ ...FRAMES[0], vars: { lat: 'secret' }, context_line: 'secret', abs_path: 'secret' }] },
          },
        ],
      },
    })
    expect(JSON.stringify(clean)).not.toContain('secret')
    expect(Object.keys(clean ?? {}).sort()).toEqual(
      ['contexts', 'environment', 'event_id', 'exception', 'level', 'platform', 'release', 'timestamp'],
    )
  })

  test('each field on the list is checked, not trusted', () => {
    const odd = {
      ...withErrors({
        type: 'SecretError',
        value: { lat: 'secret' },
        stacktrace: { frames: [{ ...FRAMES[0], function: 'secret yard', lineno: 'secret', colno: -1 }] },
      }),
      event_id: 'secret',
      timestamp: 'secret',
      release: 'secret 41.88',
      environment: 'secret 41.88',
      contexts: { browser: { name: 'secret', version: 'secret' } },
    }
    expect(cleanReport(odd)).toEqual({
      platform: 'javascript',
      level: 'error',
      contexts: {},
      exception: { values: [{ type: 'Error', value: '[removed]', stacktrace: { frames: [{ filename: 'app:///assets/index-Ab_1-x.js' }] } }] },
    })
  })

  test('every error in a chain is cleaned, and a long chain is cut', () => {
    const chain = Array.from({ length: 30 }, () => ({ type: 'RangeError', value: 'Invalid site 41.88', mechanism: { source: 'smith' } }))
    const clean = cleanReport(withErrors(...chain))
    expect(clean?.exception.values).toHaveLength(10)
    expect(JSON.stringify(clean)).not.toMatch(/41\.88|smith/)
  })

  test('a script’s address keeps only its file name', () => {
    const clean = cleanReport(
      withFrames(
        { filename: 'https://zenithqueue.example/#targets/m42?date=2027-01-05' },
        { filename: 'https://zenithqueue.example/#smith/assets/smith.js' },
        { filename: 'https://smith.example/folder/assets/skylineWorker-x.js?site=41.88#smith' },
      ),
    )
    expect(clean?.exception.values[0]?.stacktrace?.frames).toEqual([
      { filename: '[removed]' },
      { filename: '[removed]' },
      { filename: 'app:///assets/skylineWorker-x.js' },
    ])
  })

  test('an error from a browser extension alone is not the app’s to report', () => {
    const foreign = { filename: 'chrome-extension://smithid/content.js', function: 'inject', lineno: 1, colno: 1 }
    expect(cleanReport(withFrames(foreign))).toBeNull()
    // One that passes through the app is, without naming the extension.
    const mixed = cleanReport(withFrames(foreign, FRAMES[0]))
    expect(mixed?.exception.values[0]?.stacktrace?.frames[0]).toEqual({ filename: '[removed]' })
    expect(JSON.stringify(mixed)).not.toMatch(/extension|inject|smith/)
  })

  test('an error with no trace is still sent', () => {
    const quota = { type: 'QuotaExceededError', value: 'The quota has been exceeded.' }
    expect(cleanReport(withErrors(quota))?.exception).toEqual({ values: [quota] })
  })

  test.each([
    ['nothing', null],
    ['text', 'smith'],
    ['an event with no exception', { ...event, exception: undefined }],
    ['a list that isn’t one', { ...event, exception: { values: 'smith' } }],
    ['an empty list', withErrors()],
    [
      'a field that throws',
      {
        get exception() {
          throw new Error('smith')
        },
      },
    ],
  ])('%s can’t be cleaned, so it is dropped', (_, value) => {
    expect(cleanReport(value)).toBeNull()
  })

  test('the event it was given is left alone', () => {
    const before = structuredClone(event)
    cleanReport(event)
    expect(event).toEqual(before)
  })
})

describe('cleanMessage', () => {
  test.each([
    ['x is not a function', '[removed] is not a function'],
    ['Maximum call stack size exceeded', 'Maximum call stack size exceeded'],
    ['The file has no horizon points', 'The file has no horizon points'],
    ['The previews can’t be reached', 'The previews can’t be reached'],
    ["undefined is not an object (evaluating 'a.b')", 'undefined is not an object (evaluating [removed])'],
    ['Smith Yard 41.88', '[removed]'],
    ['', ''],
  ])('%j becomes %j', (message, clean) => {
    expect(cleanMessage(message)).toBe(clean)
  })

  test('a very long message takes no time and is cut', () => {
    const started = performance.now()
    expect(cleanMessage('"\' '.repeat(500_000)).length).toBeLessThan(400)
    expect(cleanMessage('not '.repeat(500_000)).length).toBeLessThan(400)
    expect(performance.now() - started).toBeLessThan(500)
  })
})

describe('browserOf', () => {
  const blink = 'AppleWebKit/537.36 (KHTML, like Gecko)'
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
  test.each([
    ['Chrome', '143', `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${blink} Chrome/143.0.0.0 Safari/537.36`],
    ['Edge', '143', `Mozilla/5.0 (Windows NT 10.0) ${blink} Chrome/143.0.0.0 Safari/537.36 Edg/143.0.1.2`],
    ['Samsung Internet', '28', `Mozilla/5.0 (Linux; Android 10; K) ${blink} SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36`],
    ['Firefox', '146', 'Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0'],
    ['Safari', '26', `${iphone} Version/26.2 Mobile/15E148 Safari/604.1`],
    ['Chrome', '143', `${iphone} CriOS/143.0.1 Mobile/15E148 Safari/604.1`],
    ['Firefox', '146', `${iphone} FxiOS/146.0 Mobile/15E148 Safari/605.1.15`],
  ])('%s %s', (name, version, agent) => {
    expect(browserOf(agent)).toEqual({ name, version })
  })

  test('one that isn’t known has no name', () => {
    expect(browserOf('Smith/41.88')).toBeUndefined()
    expect(browserOf('')).toBeUndefined()
  })
})

test('a release is named for the version and commit in the header', () => {
  expect(releaseName('0.1.7', 'a1b2c3d')).toBe('zenithqueue@0.1.7+a1b2c3d')
})
