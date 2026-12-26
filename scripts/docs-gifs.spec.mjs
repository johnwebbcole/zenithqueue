import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { BUDGET, convertMovies, overBudget } from './docs-gifs.mjs'

describe('overBudget', () => {
  test('allows a GIF exactly at both limits', () => {
    expect(overBudget(BUDGET)).toEqual([])
  })
  test('names each limit that is broken', () => {
    expect(overBudget({ ...BUDGET, bytes: BUDGET.bytes + 1 })).toEqual([expect.stringContaining('MB')])
    expect(overBudget({ ...BUDGET, seconds: BUDGET.seconds + 0.1 })).toEqual([expect.stringContaining(' s ')])
  })
  test('rejects a length that could not be read', () => {
    expect(overBudget({ bytes: 1, seconds: NaN })).toHaveLength(1)
  })
})

describe('convertMovies', () => {
  let root = ''
  const gif = () => readFileSync(join(root, 'docs/media/a.gif'), 'utf8')
  /**
   * Stand in for ffmpeg and ffprobe.
   * @param {{ status?: number, seconds?: number, missing?: boolean }} [options]
   * @returns {import('./docs-gifs.mjs').Runner}
   */
  const fake = ({ status = 0, seconds = 5, missing = false } = {}) => (command, args) => {
    if (missing) return { status: null, stdout: '', stderr: '' }
    if (command === 'ffprobe') return { status: 0, stdout: `${seconds}\n`, stderr: '' }
    if (args[0] === '-version') return { status: 0, stdout: '', stderr: '' }
    if (status === 0) writeFileSync(args.at(-1) ?? '', 'new')
    return { status, stdout: '', stderr: 'bad input' }
  }
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'docs-gifs-'))
    mkdirSync(join(root, '.docs-movies'))
    mkdirSync(join(root, 'docs/media'), { recursive: true })
    writeFileSync(join(root, 'a.docs.js'), 'steps')
    writeFileSync(join(root, 'docs/media/a.gif'), 'old')
    writeFileSync(join(root, '.docs-movies/a.json'), JSON.stringify({ spec: 'a.docs.js' }))
  })
  afterEach(() => rmSync(root, { recursive: true }))

  test('replaces the GIF and records where it came from', () => {
    expect(convertMovies(root, fake())).toEqual([{ name: 'a', problems: [] }])
    expect(gif()).toBe('new')
    const manifest = JSON.parse(readFileSync(join(root, 'docs/media/manifest.json'), 'utf8'))
    expect(manifest['a.gif']).toMatchObject({ spec: 'a.docs.js', bytes: 3, seconds: 5 })
  })
  test('forgets a GIF that was deleted', () => {
    writeFileSync(join(root, 'docs/media/manifest.json'), JSON.stringify({ 'gone.gif': { spec: 'a.docs.js' } }))
    convertMovies(root, fake())
    expect(Object.keys(JSON.parse(readFileSync(join(root, 'docs/media/manifest.json'), 'utf8')))).toEqual(['a.gif'])
  })
  test.each([
    ['ffmpeg fails', { status: 1 }, 'bad input'],
    ['the GIF is too long', { seconds: BUDGET.seconds + 1 }, 'over'],
  ])('keeps the old GIF when %s', (_, options, message) => {
    expect(convertMovies(root, fake(options))[0]?.problems).toEqual([expect.stringContaining(message)])
    expect(gif()).toBe('old')
  })
  test('says how to install ffmpeg', () => {
    expect(() => convertMovies(root, fake({ missing: true }))).toThrow(/brew install ffmpeg/)
  })
  test('says to record first', () => {
    rmSync(join(root, '.docs-movies'), { recursive: true })
    expect(() => convertMovies(root, fake())).toThrow(/docs:movies/)
    expect(existsSync(join(root, 'docs/media/manifest.json'))).toBe(false)
  })
})
