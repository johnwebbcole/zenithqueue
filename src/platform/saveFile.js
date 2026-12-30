/** Hand a file made on this device to the person: the share sheet on a phone, and a download otherwise. */

/** How long a download may take to start before its address is thrown away. */
const REVOKE_AFTER_MS = 60_000

/** @param {File} file */
function download(file) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), REVOKE_AFTER_MS)
}

/**
 * Call this straight from a click, since a browser only opens the share sheet then.
 * @param {File} file
 * @returns {Promise<boolean>} false when the person backed out of sharing it
 */
export async function saveFile(file) {
  // A computer's share sheet often can't save a file, so only touch screens use it.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return true
    } catch (cause) {
      if (cause instanceof Error && cause.name === 'AbortError') return false
    }
  }
  download(file)
  return true
}

/**
 * Offer several files in one share sheet. Call this straight from a click. Unlike `saveFile`, it never
 * downloads them instead, since a browser may let only the first through.
 * @param {File[]} files
 * @returns {Promise<'shared' | 'backed-out' | 'refused'>} 'refused' where this browser won't share them
 *   together
 */
export async function shareFiles(files) {
  if (!matchMedia('(pointer: coarse)').matches || !navigator.canShare?.({ files })) return 'refused'
  try {
    await navigator.share({ files })
    return 'shared'
  } catch (cause) {
    return cause instanceof Error && cause.name === 'AbortError' ? 'backed-out' : 'refused'
  }
}
