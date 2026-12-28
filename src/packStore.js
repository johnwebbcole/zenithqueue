/**
 * The preview pack saved on this device, in IndexedDB (D-9, Q-3): pack.json in one store and each
 * image in another, under its name in the pack.
 */

import { fromStored, storedSize, toStored } from './core/storedImage.js'

const DATABASE = 'zenithqueue-previews'
const META = 'meta'
const IMAGES = 'images'

/** @type {Promise<IDBDatabase> | undefined} */
let opening

/** @returns {Promise<IDBDatabase>} */
function database() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(META)
      request.result.createObjectStore(IMAGES)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  // A failure shouldn't stick: the next call tries again.
  opening.catch(() => (opening = undefined))
  return opening
}

/**
 * @template T
 * @param {string} store
 * @param {IDBTransactionMode} mode
 * @param {(objects: IDBObjectStore) => IDBRequest<T>} act
 * @returns {Promise<T>} once the transaction is complete, so a write is on disk
 */
async function run(store, mode, act) {
  const transaction = (await database()).transaction(store, mode)
  const request = act(transaction.objectStore(store))
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve(request.result)
    transaction.onabort = () => reject(transaction.error)
  })
}

/** @returns {Promise<unknown>} the saved pack.json, or undefined */
export const readPack = () => run(META, 'readonly', (meta) => meta.get('pack'))

/**
 * @param {import('./core/pack.js').Pack} pack
 * @returns {Promise<unknown>}
 */
export const writePack = (pack) => run(META, 'readwrite', (meta) => meta.put(pack, 'pack'))

/**
 * @param {string} name
 * @returns {Promise<Blob | undefined>}
 */
export const readImage = async (name) =>
  fromStored(await run(IMAGES, 'readonly', (images) => images.get(name)))

/**
 * @param {string} name
 * @param {Blob} blob
 * @returns {Promise<void>}
 */
export async function writeImage(name, blob) {
  // Read before the transaction opens, which would close while waiting.
  const stored = await toStored(blob)
  await run(IMAGES, 'readwrite', (images) => images.put(stored, name))
}

/**
 * @param {string} name
 * @returns {Promise<void>}
 */
export async function removeImage(name) {
  await run(IMAGES, 'readwrite', (images) => images.delete(name))
}

/** @returns {Promise<Map<string, number>>} the size of each image saved */
export async function imageSizes() {
  const transaction = (await database()).transaction(IMAGES, 'readonly')
  /** @type {Map<string, number>} */
  const sizes = new Map()
  const cursor = transaction.objectStore(IMAGES).openCursor()
  cursor.onsuccess = () => {
    const at = cursor.result
    if (!at) return
    sizes.set(String(at.key), storedSize(at.value))
    at.continue()
  }
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve(sizes)
    transaction.onabort = () => reject(transaction.error)
  })
}
