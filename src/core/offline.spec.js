import { describe, expect, it } from 'vitest'
import { applyUpdate, watchForUpdate } from './offline.js'

/** A stand-in for a ServiceWorker, moved between states by hand. */
function fakeWorker(state = 'installing') {
  const worker = Object.assign(new EventTarget(), {
    state,
    /** @type {unknown[]} */
    messages: [],
    /** @param {unknown} message */
    postMessage: (message) => void worker.messages.push(message),
    /** @param {string} next */
    become(next) {
      worker.state = next
      worker.dispatchEvent(new Event('statechange'))
    },
  })
  return worker
}

/** @param {Partial<Record<'installing' | 'waiting' | 'active', ReturnType<typeof fakeWorker> | null>>} workers */
const fakeRegistration = (workers) =>
  Object.assign(new EventTarget(), { installing: null, waiting: null, active: null, ...workers })

/** @param {ReturnType<typeof fakeRegistration>} registration */
function watch(registration) {
  let offers = 0
  watchForUpdate(registration, () => offers++)
  return () => offers
}

describe('watchForUpdate', () => {
  it('offers nothing when the first copy is saved', () => {
    const worker = fakeWorker()
    const registration = fakeRegistration({ installing: worker })
    const offers = watch(registration)
    registration.installing = null
    registration.waiting = worker
    worker.become('installed')
    expect(offers()).toBe(0)
  })

  it('offers an update that was already waiting when the app opened', () => {
    const offers = watch(fakeRegistration({ active: fakeWorker('activated'), waiting: fakeWorker('installed') }))
    expect(offers()).toBe(1)
  })

  it('offers an update that arrives while the app is open, once it is saved', () => {
    const registration = fakeRegistration({ active: fakeWorker('activated') })
    const offers = watch(registration)
    const worker = fakeWorker()
    registration.installing = worker
    registration.dispatchEvent(new Event('updatefound'))
    expect(offers()).toBe(0)
    worker.become('installed')
    expect(offers()).toBe(1)
  })

  it('offers an update that was part way through saving when watching began', () => {
    const worker = fakeWorker()
    const offers = watch(fakeRegistration({ active: fakeWorker('activated'), installing: worker }))
    worker.become('installed')
    expect(offers()).toBe(1)
  })

  it('offers nothing when saving an update fails', () => {
    const worker = fakeWorker()
    const offers = watch(fakeRegistration({ active: fakeWorker('activated'), installing: worker }))
    worker.become('redundant')
    expect(offers()).toBe(0)
  })
})

describe('applyUpdate', () => {
  it('asks the waiting version to take over, and reloads only once it has', () => {
    const waiting = fakeWorker('installed')
    let reloads = 0
    applyUpdate(fakeRegistration({ waiting }), () => reloads++)
    expect(waiting.messages).toEqual([{ type: 'SKIP_WAITING' }])
    waiting.become('activating')
    expect(reloads).toBe(0)
    waiting.become('activated')
    expect(reloads).toBe(1)
  })

  it('just reloads when the update already took over, as after Reload in another tab', () => {
    let reloads = 0
    applyUpdate(fakeRegistration({ active: fakeWorker('activated') }), () => reloads++)
    expect(reloads).toBe(1)
  })
})
