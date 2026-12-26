import { rmSync } from 'node:fs'
import { MOVIES_DIR } from './support.js'

/**
 * Drop earlier recordings, so only what this run records becomes a GIF.
 * @returns {void}
 */
export default function clean() {
  rmSync(MOVIES_DIR, { recursive: true, force: true })
}
