import { expect, test, vi } from 'vitest'
import { below, drawFrame, flat, leaves } from '../core/fixtures/madeUpFrames.js'
import { findSkyline } from '../core/skyline.js'
import { startFinder } from './skylineFinder.js'

const frame = drawFrame({ width: 40, height: 60, sky: flat([120, 165, 220]), things: [below(() => 30, leaves([18, 32, 14], [52, 84, 38]))] })

/** @returns {import('./skylineFinder.js').Helper & { postMessage: import('vitest').Mock }} */
const helper = () => ({ postMessage: vi.fn(), terminate: vi.fn(), onmessage: null, onerror: null })

test('asks the worker, and gives back its answer', async () => {
  const worker = helper()
  const { find, stop } = startFinder(() => worker)
  const asked = find(frame)
  expect(worker.postMessage).toHaveBeenCalledExactlyOnceWith(frame)
  const answer = findSkyline(frame)
  worker.onmessage?.call(/** @type {Worker} */ (/** @type {unknown} */ (worker)), new MessageEvent('message', { data: answer }))
  expect(await asked).toBe(answer)
  stop()
  expect(worker.terminate).toHaveBeenCalledOnce()
})

test('does it here when there is no worker, or it fails before or after it is asked', async () => {
  const answer = findSkyline(frame)
  expect(await startFinder(() => { throw new Error('No workers') }).find(frame)).toEqual(answer)
  const fail = (/** @type {ReturnType<typeof helper>} */ worker) =>
    worker.onerror?.call(/** @type {Worker} */ (/** @type {unknown} */ (worker)), /** @type {ErrorEvent} */ (new Event('error')))
  const early = helper()
  const first = startFinder(() => early)
  fail(early)
  expect(await first.find(frame)).toEqual(answer)
  const late = helper()
  const second = startFinder(() => late)
  const asked = second.find(frame)
  fail(late)
  expect(await asked).toEqual(answer)
  expect(await second.find(frame)).toEqual(answer)
  expect(late.postMessage).toHaveBeenCalledOnce()
})
