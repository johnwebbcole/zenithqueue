/**
 * The person's own images of each target, in IndexedDB on this device only (D-34). They are too big
 * for the settings file, so no backup holds them.
 */

import { fromStored, toStored } from './core/storedImage.js'

/** @typedef {{ key: number, blob: Blob }} OwnImage */

const DATABASE = 'zenithqueue-own-images'
const IMAGES = 'images'
const BY_TARGET = 'target'

/** @type {Promise<IDBDatabase> | undefined} */
let opening

/** @returns {Promise<IDBDatabase>} */
function database() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(IMAGES, { autoIncrement: true }).createIndex(BY_TARGET, 'target')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  // A failure shouldn't stick: the next call tries again.
  opening.catch(() => (opening = undefined))
  return opening
}

/**
 * @param {IDBTransactionMode} mode
 * @param {(images: IDBObjectStore) => void} act
 * @returns {Promise<void>} once the transaction is complete, so a write is on disk
 */
async function run(mode, act) {
  const transaction = (await database()).transaction(IMAGES, mode)
  act(transaction.objectStore(IMAGES))
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error)
  })
}

/**
 * @param {string} targetId
 * @returns {Promise<OwnImage[]>} oldest first
 */
export async function ownImages(targetId) {
  /** @type {OwnImage[]} */
  const found = []
  await run('readonly', (images) => {
    const cursor = images.index(BY_TARGET).openCursor(IDBKeyRange.only(targetId))
    cursor.onsuccess = () => {
      const at = cursor.result
      if (!at) return
      const blob = fromStored(at.value.blob)
      if (blob) found.push({ key: Number(at.primaryKey), blob })
      at.continue()
    }
  })
  return found
}

/**
 * @param {string} targetId
 * @param {Blob} blob
 * @returns {Promise<void>}
 */
export async function addOwnImage(targetId, blob) {
  const stored = await toStored(blob)
  await run('readwrite', (images) => void images.add({ target: targetId, blob: stored }))
}

/**
 * @param {number} key
 * @returns {Promise<void>}
 */
export const removeOwnImage = (key) => run('readwrite', (images) => void images.delete(key))
