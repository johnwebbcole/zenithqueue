/**
 * How an image is kept in IndexedDB: its bytes and type. WebKit refuses to store a Blob where the
 * storage is temporary, as in a private window. Images saved before as Blobs are still read.
 */

/** @typedef {{ type: string, data: ArrayBuffer }} StoredImage */

/** @returns {value is StoredImage} */
const isStored = (/** @type {any} */ value) => value?.data instanceof ArrayBuffer

/**
 * @param {Blob} blob
 * @returns {Promise<StoredImage>}
 */
export const toStored = async (blob) => ({ type: blob.type, data: await blob.arrayBuffer() })

/**
 * @param {unknown} value  as read from the store
 * @returns {Blob | undefined} the image, or nothing where there is none
 */
export function fromStored(value) {
  if (value instanceof Blob) return value
  return isStored(value) ? new Blob([value.data], { type: value.type }) : undefined
}

/**
 * @param {unknown} value  as read from the store
 * @returns {number} the image's size in bytes
 */
export function storedSize(value) {
  if (value instanceof Blob) return value.size
  return isStored(value) ? value.data.byteLength : 0
}
