/** Export the settings as a backup file. */
import { backupFileName, toBackup } from './core/backup.js'
import { saveFile } from './platform/saveFile.js'
import { recordBackup, settings } from './state.svelte.js'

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
  if (await saveFile(file)) recordBackup(now.toISOString(), held)
}
