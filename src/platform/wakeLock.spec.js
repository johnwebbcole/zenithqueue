import { describe, expect, test, vi } from 'vitest'
import { keepAwake } from './wakeLock.js'

const settle = () => new Promise((done) => setTimeout(done))

function fakes() {
  const release = vi.fn(async () => {})
  const request = vi.fn(async () => ({ release }))
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  const show = (/** @type {string} */ state) => {
    doc.visibilityState = state
    doc.dispatchEvent(new Event('visibilitychange'))
  }
  return { release, request, doc, show, nav: { wakeLock: { request } } }
}

describe('keeping the screen on', () => {
  test('asks at once, again when the page comes back, and lets go at the end', async () => {
    const { nav, doc, request, release, show } = fakes()
    const stop = keepAwake(nav, doc)
    await settle()
    show('hidden')
    show('visible')
    await settle()
    expect(request).toHaveBeenCalledTimes(2)
    stop()
    expect(release).toHaveBeenCalled()
    show('visible')
    expect(request).toHaveBeenCalledTimes(2)
  })

  test('lets go of a lock granted after it stopped', async () => {
    const { nav, doc, release } = fakes()
    keepAwake(nav, doc)()
    await settle()
    expect(release).toHaveBeenCalledOnce()
  })

  test('carries on without the API, or when it is refused', async () => {
    const { doc } = fakes()
    expect(() => keepAwake({}, doc)()).not.toThrow()
    const refused = { wakeLock: { request: async () => Promise.reject(new Error('NotAllowedError')) } }
    const stop = keepAwake(refused, doc)
    await settle()
    expect(stop).not.toThrow()
  })
})
