/** The preview pack: what the server offers, what is saved on this device, and saving it. */
import { SvelteMap } from 'svelte/reactivity'
import { downloadFiles } from './core/download.js'
import { missingFiles, packUpdate, toPack, withSignals } from './core/pack.js'
import { failureOf, NotStored } from './core/saveFailure.js'
import signals from './data/signals.json' with { type: 'json' }
import { TARGETS } from './data/targets.js'
import { askToKeepData } from './keeping.svelte.js'
import { imageSizes, readPack, removeImage, writeImage, writePack } from './packStore.js'

/** @typedef {import('./core/pack.js').Pack} Pack */
/** @typedef {import('./core/pack.js').ServerState} ServerState */

/** The pack is served beside the app, and may not be there at all. */
const address = (/** @type {string} */ name) => `${import.meta.env.BASE_URL}previews/${name}`

class Previews {
  /** The saved pack, which gives the pictures. @type {Pack | null} */
  saved = $state.raw(null)
  /** The pack the server has now, when it can be reached. @type {Pack | null} */
  offered = $state.raw(null)
  /** How the server answered the last look. @type {ServerState} */
  server = $state('asking')
  /** The size of each image saved. */
  sizes = /** @type {SvelteMap<string, number>} */ (new SvelteMap())
  /** @type {'idle' | 'saving' | 'failed'} */
  status = $state('idle')
  /** What stopped the last save, when it failed. @type {import('./core/saveFailure.js').Failure} */
  failure = $state('connection')
}

export const previews = new Previews()

// The app's own file, never a pack's, so that saving pictures changes no score.
const rated = withSignals(TARGETS, signals.targets)

/** @returns {import('./core/target.js').Target[]} every target, with the brightness measured for it */
export const targets = () => rated

/**
 * Ask the server for its pack, and save it over this device's when only pack.json has changed.
 * @returns {Promise<void>}
 */
export async function checkOffered() {
  const answer = await askServer()
  // Not shown until this device's pictures are listed, or a saved one would be fetched again.
  await loadPreviews()
  previews.offered = answer.pack
  previews.server = answer.server
  await updateSaved()
}

/** @returns {Promise<{ pack: Pack | null, server: ServerState }>} */
async function askServer() {
  let response
  try {
    response = await fetch(address('pack.json'), { cache: 'no-cache' })
  } catch {
    return { pack: null, server: 'unreachable' }
  }
  try {
    return { pack: response.ok ? toPack(await response.json()) : null, server: 'answered' }
  } catch {
    // Not a pack, such as the app's own page where there is none.
    return { pack: null, server: 'answered' }
  }
}

/** @returns {Promise<void>} */
async function updateSaved() {
  // A save in progress writes pack.json itself.
  if (previews.status === 'saving') return
  const update = packUpdate(previews.saved, previews.offered, previews.sizes)
  if (!update) return
  try {
    await writePack(update)
    previews.saved = update
  } catch {
    // No room, say. The saved one stands, and the next look tries again.
  }
}

/** @type {Promise<void> | undefined} */
let loading

/** Read what this device holds, once. @returns {Promise<void>} */
export function loadPreviews() {
  loading ??= readSaved()
  return loading
}

/** @returns {Promise<void>} */
async function readSaved() {
  try {
    const [pack, sizes] = await Promise.all([readPack(), imageSizes()])
    for (const [name, size] of sizes) previews.sizes.set(name, size)
    previews.saved = toPack(pack)
  } catch {
    // No storage, such as in some private windows. The list works without it.
  }
}

/**
 * @template T
 * @param {Promise<T>} work  something done with this device's storage
 * @returns {Promise<T>}
 */
const stored = (work) =>
  work.catch((error) => {
    throw new NotStored(error)
  })

/**
 * Save every image not yet on this device. What has arrived stays if it fails.
 * @returns {Promise<void>}
 */
export async function savePreviews() {
  if (previews.status === 'saving') return
  previews.status = 'saving'
  // Not waited for: a browser that asks the person mustn't hold up the save.
  askToKeepData()
  try {
    await checkOffered()
    const pack = previews.offered
    if (!pack) throw new Error('The previews can’t be reached')
    // First, so that the pictures already here can be shown.
    await stored(writePack(pack))
    previews.saved = pack
    await downloadFiles(missingFiles(pack, previews.sizes), {
      fetchFile: async (name) => {
        const response = await fetch(address(name), { cache: 'no-cache' })
        if (!response.ok) throw new Error(`${name}: ${response.status}`)
        return response.blob()
      },
      put: (name, blob) => stored(writeImage(name, blob)),
      onfile: (name, blob) => previews.sizes.set(name, blob.size),
    })
    for (const name of [...previews.sizes.keys()]) {
      if (name in pack.images) continue
      await stored(removeImage(name))
      previews.sizes.delete(name)
    }
    previews.status = 'idle'
  } catch (error) {
    previews.failure = failureOf(error)
    previews.status = 'failed'
  }
}
