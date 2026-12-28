/** Whether the browser has agreed to keep what is saved on this device. */
import { askToKeep, isKept } from './platform/persist.js'

/** Null until it says, and where it can't. @type {{ kept: boolean | null }} */
export const keeping = $state({ kept: null })

/** @returns {Promise<void>} */
export async function lookKept() {
  keeping.kept = await isKept()
}

/** @returns {Promise<void>} */
export async function askToKeepData() {
  keeping.kept = await askToKeep()
}
