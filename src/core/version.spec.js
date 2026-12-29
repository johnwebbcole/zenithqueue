import { describe, expect, it } from 'vitest'
import { versionLabel, versionSpoken } from './version.js'

describe('versionLabel', () => {
  it('names the version and the commit', () => {
    expect(versionLabel('0.1.0', 'a1b2c3d')).toBe('v0.1.0 · a1b2c3d')
  })

  it('says dev for a development run', () => {
    expect(versionLabel('0.1.0', 'dev')).toBe('v0.1.0 · dev')
  })

  it('says dev when there is no commit', () => {
    expect(versionLabel('0.1.0', '')).toBe('v0.1.0 · dev')
  })
})

describe('versionSpoken', () => {
  it('reads the version and the build', () => {
    expect(versionSpoken('0.1.0', 'a1b2c3d')).toBe('Version 0.1.0, build a1b2c3d')
  })

  it('reads a build with no commit as a development one', () => {
    expect(versionSpoken('0.1.0', 'dev')).toBe('Version 0.1.0, development build')
    expect(versionSpoken('0.1.0', '')).toBe('Version 0.1.0, development build')
  })
})
