/**
 * Turn on the hooks in scripts/hooks. `npm install` runs this, so it never fails one.
 */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HOOKS = 'scripts/hooks'

/**
 * @param {string} root  the project's folder
 * @returns {string | null} why the hooks aren't on, when the person should hear it
 */
export function installHooks(root) {
  // A downloaded archive has no .git, and may sit inside someone else's repository.
  if (!existsSync(join(root, '.git'))) return null
  /** @param {string[]} args */
  const git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: 'pipe' }).trim()
  try {
    const set = git(['config', '--default', '', '--get', 'core.hooksPath'])
    if (set && set !== HOOKS)
      return `The pre-push hook was not turned on: core.hooksPath is already ${set}`
    if (!set) git(['config', 'core.hooksPath', HOOKS])
    return null
  } catch (error) {
    return `The pre-push hook was not turned on: ${/** @type {Error} */ (error).message}`
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const why = installHooks(fileURLToPath(new URL('../', import.meta.url)))
  if (why) console.warn(why)
}
