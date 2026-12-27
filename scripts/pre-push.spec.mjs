import { describe, expect, test } from 'vitest'
import { decide, readPush } from './pre-push.mjs'

const HEAD = 'a'.repeat(40)
const OLD = 'b'.repeat(40)
const NONE = '0'.repeat(40)

/**
 * What the hook does with git's input, on a checkout at HEAD.
 * @param {string} input
 * @param {string[]} [changed]
 */
const on = (input, changed = []) => decide(readPush(input), { head: HEAD, changed })

describe('readPush', () => {
  test('reads each line git gives the hook', () => {
    expect(readPush(`refs/heads/a ${HEAD} refs/heads/b ${OLD}\n`)).toEqual([
      { localRef: 'refs/heads/a', localSha: HEAD, remoteRef: 'refs/heads/b', remoteSha: OLD },
    ])
  })
  test('reads nothing from no input', () => {
    expect(readPush('')).toEqual([])
    expect(readPush('\n')).toEqual([])
  })
})

describe('decide', () => {
  test('checks a normal push', () => {
    expect(on(`refs/heads/main ${HEAD} refs/heads/main ${OLD}\n`)).toEqual({ action: 'check' })
  })
  test('checks a new branch', () => {
    expect(on(`refs/heads/12-x ${HEAD} refs/heads/12-x ${NONE}\n`)).toEqual({ action: 'check' })
  })
  test('checks a push of HEAD, which git names as it was typed', () => {
    expect(on(`HEAD ${HEAD} refs/heads/12-x ${NONE}\n`)).toEqual({ action: 'check' })
  })
  test('skips a push that only deletes', () => {
    expect(on(`(delete) ${NONE} refs/heads/12-x ${OLD}\n`)).toMatchObject({ action: 'skip' })
  })
  test('skips a delete even with changed files', () => {
    expect(on(`(delete) ${NONE} refs/heads/12-x ${OLD}\n`, ['a.js'])).toMatchObject({ action: 'skip' })
  })
  test('skips a push that sends nothing', () => {
    expect(on('')).toMatchObject({ action: 'skip' })
  })
  test('stops a branch that is not checked out, and names it', () => {
    expect(on(`refs/heads/other ${OLD} refs/heads/other ${NONE}\n`)).toEqual({
      action: 'stop',
      reason: expect.stringContaining('refs/heads/other'),
    })
  })
  test('stops when any one of several branches is not checked out', () => {
    const input = `refs/heads/main ${HEAD} refs/heads/main ${OLD}\nrefs/heads/other ${OLD} refs/heads/other ${NONE}\n`
    expect(on(input)).toMatchObject({ action: 'stop' })
  })
  test('checks a push that also deletes a branch', () => {
    const input = `(delete) ${NONE} refs/heads/x ${OLD}\nrefs/heads/main ${HEAD} refs/heads/main ${OLD}\n`
    expect(on(input)).toEqual({ action: 'check' })
  })
  test('stops on changed tracked files, and names them', () => {
    expect(on(`refs/heads/main ${HEAD} refs/heads/main ${OLD}\n`, ['src/a.js', 'b.md'])).toEqual({
      action: 'stop',
      reason: expect.stringContaining('src/a.js, b.md'),
    })
  })
})
