/** The commit a build is made from, for the label in the header. */
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

/**
 * The short name of `HEAD` in the repository at `root`. Only that folder's own `.git` is read: git
 * isn't left to search upwards, so a copy inside another repository never takes its commit.
 * Uncommitted changes aren't marked.
 *
 * @param {string} root  the project folder
 * @returns {string} `dev` if git can't tell
 */
export function buildCommit(root) {
  // A git hook sets variables that point at its own repository.
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))
  try {
    return execFileSync('git', [`--git-dir=${join(root, '.git')}`, 'rev-parse', '--short', 'HEAD'], {
      env,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return 'dev'
  }
}
