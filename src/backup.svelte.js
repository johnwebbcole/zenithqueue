/** Hand the backup file to the person: the share sheet on a phone, and a download otherwise. */
import { backupFileName, toBackup } from './core/backup.js'
import { recordBackup, settings } from './state.svelte.js'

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
 * Export the settings, and remember the backup unless the person backed out of sharing it.
 * @returns {Promise<void>}
 */
export async function exportSettings() {
  const now = new Date()
  // The settings can change while the share sheet is open, so remember the ones in the file.
  const held = $state.snapshot(settings)
  const text = toBackup(held, now)
  const file = new File([text], backupFileName(now), { type: 'application/json' })
  // A computer's share sheet often can't save a file, so only touch screens use it.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
    } catch (cause) {
      if (cause instanceof Error && cause.name === 'AbortError') return
      download(file)
    }
  } else {
    download(file)
  }
  recordBackup(now.toISOString(), held)
}
