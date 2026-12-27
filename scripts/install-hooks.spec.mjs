import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { installHooks } from './install-hooks.mjs'

describe('installHooks', () => {
  let root = ''
  /** @param {string[]} args */
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
  const hooksPath = () => git('config', '--default', '', '--get', 'core.hooksPath')

  beforeEach(() => {
    // The machine's own git settings mustn't change what these see.
    vi.stubEnv('GIT_CONFIG_GLOBAL', '/dev/null')
    vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1')
    root = mkdtempSync(join(tmpdir(), 'hooks-'))
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    rmSync(root, { recursive: true })
  })

  test('turns the hooks on in a clone, and can run again', () => {
    git('init', '-q')
    expect(installHooks(root)).toBeNull()
    expect(installHooks(root)).toBeNull()
    expect(hooksPath()).toBe('scripts/hooks')
  })
  test('does nothing in a downloaded archive', () => {
    expect(installHooks(root)).toBeNull()
  })
  test('leaves a repository that holds a downloaded archive alone', () => {
    git('init', '-q')
    mkdirSync(join(root, 'archive'))
    installHooks(join(root, 'archive'))
    expect(hooksPath()).toBe('')
  })
  test('leaves hooks that are already set, and says so', () => {
    git('init', '-q')
    git('config', 'core.hooksPath', 'mine')
    expect(installHooks(root)).toContain('mine')
    expect(hooksPath()).toBe('mine')
  })
  test('says so, without failing, when git does', () => {
    git('init', '-q')
    vi.stubEnv('PATH', '')
    expect(installHooks(root)).toContain('not turned on')
  })
})
