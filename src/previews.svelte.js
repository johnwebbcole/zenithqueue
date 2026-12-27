/** The preview pack: what the server offers, what is saved on this device, and saving it. */
import { SvelteMap } from 'svelte/reactivity'
import { downloadFiles } from './core/download.js'
import { missingFiles, packUpdate, toPack, withSignals } from './core/pack.js'
import { TARGETS } from './data/targets.js'
import { imageSizes, readPack, removeImage, writeImage, writePack } from './packStore.js'

/** @typedef {import('./core/pack.js').Pack} Pack */

/** The pack is served beside the app, and may not be there at all. */
const address = (/** @type {string} */ name) => `${import.meta.env.BASE_URL}previews/${name}`

class Previews {
  /** The saved pack, which gives the pictures and the brightness. @type {Pack | null} */
  saved = $state.raw(null)
  /** The pack the server has now, when it can be reached. @type {Pack | null} */
  offered = $state.raw(null)
  /** The size of each image saved. */
  sizes = /** @type {SvelteMap<string, number>} */ (new SvelteMap())
  /** @type {'idle' | 'saving' | 'failed'} */
  status = $state('idle')
}

export const previews = new Previews()

const rated = $derived(withSignals(TARGETS, previews.saved))

/** @returns {import('./core/target.js').Target[]} every target, with the brightness the saved pack measured */
export const targets = () => rated

/**
 * Ask the server for its pack, and save it over this device's when only pack.json has changed.
 * @returns {Promise<void>}
 */
export async function checkOffered() {
  try {
    const response = await fetch(address('pack.json'), { cache: 'no-cache' })
    previews.offered = response.ok ? toPack(await response.json()) : null
  } catch {
    previews.offered = null
  }
  await loadPreviews()
  await updateSaved()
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
 * Save every image not yet on this device. What has arrived stays if it fails.
 * @returns {Promise<void>}
 */
export async function savePreviews() {
  if (previews.status === 'saving') return
  previews.status = 'saving'
  try {
    await checkOffered()
    const pack = previews.offered
    if (!pack) throw new Error('The previews can’t be reached')
    // First, so that the pictures already here can be shown and scored.
    await writePack(pack)
    previews.saved = pack
    await downloadFiles(missingFiles(pack, previews.sizes), {
      fetchFile: async (name) => {
        const response = await fetch(address(name), { cache: 'no-cache' })
        if (!response.ok) throw new Error(`${name}: ${response.status}`)
        return response.blob()
      },
      put: writeImage,
      onfile: (name, blob) => previews.sizes.set(name, blob.size),
    })
    for (const name of [...previews.sizes.keys()]) {
      if (name in pack.images) continue
      await removeImage(name)
      previews.sizes.delete(name)
    }
    previews.status = 'idle'
  } catch {
    previews.status = 'failed'
  }
}
