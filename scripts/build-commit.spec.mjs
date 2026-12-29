import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildCommit } from './build-commit.mjs'

let root = ''

/** git with none of a hook's variables, which would point it at this repository. */
const git = (/** @type {string} */ cwd, /** @type {string[]} */ ...args) =>
  execFileSync('git', args, {
    cwd,
    env: Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))),
    encoding: 'utf8',
  }).trim()

/** A repository with one commit; returns its short name. */
function repository(/** @type {string} */ folder) {
  mkdirSync(folder, { recursive: true })
  git(folder, 'init', '--quiet')
  writeFileSync(join(folder, 'file'), folder)
  git(folder, 'add', 'file')
  git(folder, '-c', 'user.name=T', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', 'commit', '--quiet', '--no-verify', '-m', 'one')
  return git(folder, 'rev-parse', '--short', 'HEAD')
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'zenithqueue-commit-'))
})
afterEach(() => {
  vi.unstubAllEnvs()
  rmSync(root, { recursive: true, force: true })
})

describe('buildCommit', () => {
  it('is the short name of the folder’s HEAD', () => {
    const commit = repository(root)
    expect(buildCommit(root)).toBe(commit)
  })

  it('is dev in a folder that isn’t a repository', () => {
    expect(buildCommit(root)).toBe('dev')
  })

  it('never takes the commit of a repository around the folder', () => {
    repository(root)
    const inside = join(root, 'copy')
    mkdirSync(inside)
    expect(buildCommit(inside)).toBe('dev')
  })

  it('ignores the variables a git hook sets', () => {
    const commit = repository(join(root, 'mine'))
    repository(join(root, 'other'))
    vi.stubEnv('GIT_DIR', join(root, 'other/.git'))
    vi.stubEnv('GIT_WORK_TREE', join(root, 'other'))
    expect(buildCommit(join(root, 'mine'))).toBe(commit)
  })

  it('is dev when git is missing', () => {
    repository(root)
    vi.stubEnv('PATH', '')
    expect(buildCommit(root)).toBe('dev')
  })
})
