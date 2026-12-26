import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { docsMediaProblems, hashFile } from './docs-media.mjs'

test('the docs in this repository are sound', () => {
  expect(docsMediaProblems(fileURLToPath(new URL('..', import.meta.url)))).toEqual([])
})

describe('docsMediaProblems', () => {
  let root = ''
  const write = (/** @type {string} */ file, /** @type {string} */ text) => {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), text)
  }
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'docs-media-'))
    write('README.md', '[Docs](docs/page.md) and [a site](https://example.com)')
    write('docs/page.md', '![A mask being imported](./media/a.gif) [Home](../README.md#top)')
    write('docs/media/a.gif', 'gif')
    write('e2e/docs/a.docs.js', 'steps')
    const specHash = hashFile(join(root, 'e2e/docs/a.docs.js'))
    write('docs/media/manifest.json', JSON.stringify({ 'a.gif': { spec: 'e2e/docs/a.docs.js', specHash } }))
  })
  afterEach(() => rmSync(root, { recursive: true }))

  test('accepts a used, current GIF', () => {
    expect(docsMediaProblems(root)).toEqual([])
  })
  test('finds a link to a missing file', () => {
    write('README.md', '[Docs](docs/gone.md)')
    expect(docsMediaProblems(root)).toEqual([expect.stringContaining('docs/gone.md')])
  })
  test('finds a picture with no alt text', () => {
    write('docs/page.md', '![](media/a.gif)')
    expect(docsMediaProblems(root)).toEqual([expect.stringContaining('alt text')])
  })
  test('finds a GIF on no page', () => {
    write('docs/page.md', 'Nothing here')
    expect(docsMediaProblems(root)).toEqual([expect.stringContaining('on no page')])
  })
  test('finds a GIF whose recording changed', () => {
    write('e2e/docs/a.docs.js', 'new steps')
    expect(docsMediaProblems(root)).toEqual([expect.stringContaining('out of date')])
  })
  test('finds a GIF whose recording is gone', () => {
    rmSync(join(root, 'e2e/docs/a.docs.js'))
    expect(docsMediaProblems(root)).toEqual([expect.stringContaining('which is gone')])
  })
  test('finds a GIF nobody recorded', () => {
    rmSync(join(root, 'docs/media/manifest.json'))
    expect(docsMediaProblems(root)).toEqual([expect.stringContaining('no recording')])
  })
})
