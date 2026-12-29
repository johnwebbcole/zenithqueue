import { afterEach, describe, expect, test, vi } from 'vitest'
import config from '../vite.config.js'
import { versionLabel } from '../src/core/version.js'
import packageJson from '../package.json' with { type: 'json' }

/** @returns {string} what the header shows in a build made now */
function label() {
  const { define } = /** @type {(env: { command: 'build', mode: string }) => { define: Record<string, string> }} */ (
    /** @type {unknown} */ (config)
  )({ command: 'build', mode: 'production' })
  return versionLabel(JSON.parse(define.__APP_VERSION__ ?? ''), 'a1b2c3d')
}

describe('the version in a build', () => {
  afterEach(() => vi.unstubAllEnvs())

  test('is the one publishing sets', () => {
    vi.stubEnv('ZENITHQUEUE_VERSION', '0.1.7')
    expect(label()).toBe('v0.1.7 · a1b2c3d')
  })
  test('is package.json’s otherwise', () => {
    vi.stubEnv('ZENITHQUEUE_VERSION', '')
    expect(label()).toBe(versionLabel(packageJson.version, 'a1b2c3d'))
  })
})
