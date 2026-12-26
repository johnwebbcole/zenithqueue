/** Redraw a picked image small enough to keep. Only the pixels survive, so no location goes with it. */
import { shrunkSize } from '../core/ownImages.js'

const QUALITY = 0.85

/**
 * @param {Blob} file
 * @returns {Promise<Blob>} a JPEG
 * @throws when the browser can't read the file as an image
 */
export async function shrinkImage(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const canvas = document.createElement('canvas')
    ;[canvas.width, canvas.height] = shrunkSize(bitmap.width, bitmap.height)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No canvas')
    // A JPEG has no transparency, and the sky is black.
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return await new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No picture'))), 'image/jpeg', QUALITY),
    )
  } finally {
    bitmap.close()
  }
}
