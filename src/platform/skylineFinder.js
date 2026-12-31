import { findSkyline } from '../core/skyline.js'

/** @typedef {import('../core/skyline.js').Frame} Frame */
/** @typedef {import('../core/skyline.js').Skyline} Skyline */
/** @typedef {Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror'>} Helper */

const makeWorker = () => new Worker(new URL('./skylineWorker.js', import.meta.url), { type: 'module' })

/**
 * Look for the skyline in one frame at a time, in a worker where the browser has one. A frame goes no
 * further than that (D-48).
 * @param {() => Helper} [make]
 * @returns {{ find: (frame: Frame) => Promise<Skyline>, stop: () => void }} wait for each answer
 *   before asking again. After `stop`, one that is awaited never comes.
 */
export function startFinder(make = makeWorker) {
  /** @type {Helper | null} */
  let worker = null
  /** What is being waited for. @type {{ frame: Frame, resolve: (skyline: Skyline) => void } | null} */
  let asked = null
  try {
    worker = make()
    worker.onmessage = ({ data }) => asked?.resolve(data)
    // One that wouldn't load or run would do no better next time. It can fail before it is asked.
    worker.onerror = () => {
      worker?.terminate()
      worker = null
      asked?.resolve(findSkyline(asked.frame))
    }
  } catch {
    // Done here instead, more slowly.
  }
  return {
    find: (frame) =>
      new Promise((resolve) => {
        if (!worker) return resolve(findSkyline(frame))
        asked = { frame, resolve }
        const { data, width, height } = frame
        worker.postMessage({ data, width, height })
      }),
    stop: () => worker?.terminate(),
  }
}
