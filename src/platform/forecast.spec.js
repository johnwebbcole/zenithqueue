import { afterEach, expect, it, vi } from 'vitest'
import { BadAnswer, fetchForecast, postForecast } from './forecast.js'

const ADDRESS = 'https://weather.test/v1/forecast?latitude=41.9'
const going = () => new AbortController().signal
afterEach(() => void vi.useRealTimers())

it('asks with no referrer, no credentials and no cached copy, and follows no redirect', async () => {
  const get = vi.fn(async (/** @type {string} */ _address, /** @type {RequestInit} */ _options) => new Response('{"a":1}'))
  expect(await fetchForecast(ADDRESS, going(), { get })).toEqual({ a: 1 })
  expect(get).toHaveBeenCalledTimes(1)
  const [address, options] = get.mock.calls[0] ?? []
  expect(address).toBe(ADDRESS)
  const { signal, ...rest } = options ?? {}
  expect(signal).toBeInstanceOf(AbortSignal)
  // Exactly these: no headers and no body.
  expect(rest).toEqual({ referrerPolicy: 'no-referrer', credentials: 'omit', cache: 'no-store', redirect: 'error' })
})

it('can leave out the no-cache headers, for a service that asks for that', async () => {
  const get = vi.fn(async (/** @type {string} */ _address, /** @type {RequestInit} */ _options) => new Response('{}'))
  await fetchForecast(ADDRESS, going(), { get, cache: 'default' })
  const { signal: _, ...rest } = get.mock.calls[0]?.[1] ?? {}
  expect(rest).toEqual({ referrerPolicy: 'no-referrer', credentials: 'omit', cache: 'default', redirect: 'error' })
})

it.each([
  ['an error answer', new Response('{"error":true}', { status: 429 })],
  ['an answer that isn’t JSON', new Response('<html>')],
  ['an error in XML with status 200', new Response('<?xml version="1.0"?><ServiceExceptionReport/>', { status: 200 })],
])('%s is a bad answer', async (_, response) => {
  await expect(fetchForecast(ADDRESS, going(), { get: async () => response })).rejects.toBeInstanceOf(BadAnswer)
})

it('no connection is not a bad answer', async () => {
  const get = async () => Promise.reject(new TypeError('Failed to fetch'))
  await expect(fetchForecast(ADDRESS, going(), { get })).rejects.toBeInstanceOf(TypeError)
})

/** A server that never answers. */
const hang = (/** @type {string} */ _, /** @type {RequestInit} */ { signal }) =>
  /** @type {Promise<Response>} */ (new Promise((_, reject) => signal?.addEventListener('abort', () => reject(signal.reason))))

it('gives up after the time limit', async () => {
  vi.useFakeTimers()
  const answer = expect(fetchForecast(ADDRESS, going(), { get: hang, limitMs: 1000 })).rejects.toThrow('time')
  await vi.advanceTimersByTimeAsync(1000)
  await answer
})

it('the time limit covers an answer that stops half way', async () => {
  vi.useFakeTimers()
  const get = async (/** @type {string} */ _, /** @type {RequestInit} */ { signal }) => {
    const body = new ReadableStream({ start: (c) => signal?.addEventListener('abort', () => c.error(signal.reason)) })
    return new Response(body)
  }
  const answer = expect(fetchForecast(ADDRESS, going(), { get, limitMs: 1000 })).rejects.not.toBeInstanceOf(BadAnswer)
  await vi.advanceTimersByTimeAsync(1000)
  await answer
})

it('stops when told to, even before it starts', async () => {
  const stop = new AbortController()
  const answer = expect(fetchForecast(ADDRESS, stop.signal, { get: hang })).rejects.toThrow()
  stop.abort()
  await answer
  const get = vi.fn(hang)
  await expect(fetchForecast(ADDRESS, stop.signal, { get })).rejects.toThrow()
  expect(get).not.toHaveBeenCalled()
})

/** Made up, and plainly so. */
const BODY = { APIKey: 'MADE-UP-KEY-not-real', Latitude: 41.9 }

it('a post has the body as JSON, its type, and nothing else new', async () => {
  const get = vi.fn(async (/** @type {string} */ _address, /** @type {RequestInit} */ _options) => new Response('{"a":1}'))
  expect(await postForecast('https://weather.test/api', BODY, going(), { get })).toEqual({ status: 200, body: { a: 1 } })
  const [address, options] = get.mock.calls[0] ?? []
  expect(address).toBe('https://weather.test/api')
  const { signal: _, ...rest } = options ?? {}
  expect(rest).toEqual({
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(BODY),
    referrerPolicy: 'no-referrer',
    credentials: 'omit',
    cache: 'no-store',
    redirect: 'error',
  })
})

it.each([
  [403, '{"ErrorInfo":"Invalid"}', { ErrorInfo: 'Invalid' }],
  [429, 'Too many requests', 'Too many requests'],
  [200, '', ''],
])('a post gives back an answer of any kind (%i)', async (status, text, body) => {
  expect(await postForecast(ADDRESS, BODY, going(), { get: async () => new Response(text, { status }) })).toEqual({ status, body })
})

it('a post with no connection or no time fails, with nothing of what was sent in the error', async () => {
  const fail = async (/** @type {any} */ limits) => postForecast(ADDRESS, BODY, going(), limits).catch((error) => error)
  const errors = [await fail({ get: async () => Promise.reject(new TypeError('Failed to fetch')) }), await fail({ get: hang, limitMs: 1 })]
  for (const error of errors) {
    expect(error).toBeInstanceOf(Error)
    expect(`${error} ${error.stack} ${JSON.stringify(error)}`).not.toContain(BODY.APIKey)
  }
})
