import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import {
  addPagesFiles,
  checkEmail,
  checkPack,
  commitAndPush,
  hznPoints,
  readSecrets,
  searchBuild,
} from './publish.mjs'

// Every place and tree line here is made up.
const PLACE = { lat: 41.23456, lon: -97.65432 }
const TREE = /** @type {[number, number][]} */ ([
  [0, 21],
  [13, 24.5],
  [27, 31],
  [44, 18],
  [58, 22],
  [71, 26],
])
const SECRETS = { places: [PLACE], trees: [TREE] }
const NOTHING = { places: [], trees: [] }

/** @type {string} */
let dir
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'publish-spec-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

/**
 * @param {Record<string, string>} files  path under `dir` to content
 */
function write(files) {
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), content)
  }
}

/** @param {string} content */
const hits = (content, secrets = SECRETS, name = 'assets/a.js') => searchBuild([{ name, content }], secrets)

describe('searchBuild, by name', () => {
  test.each([
    'private/setup.json',
    'icons/yard.HZN',
    'me.zenithqueue.json',
    'zenithqueue-2026-01-01.json',
    'Back Yard.txt',
    'x/backyard-tree.png',
  ])('finds %s', (name) => {
    expect(searchBuild([{ name }], NOTHING)).toEqual([{ file: name, kind: 'a personal file' }])
  })
  test('passes the files of a build', () => {
    const names = ['index.html', 'sw.js', 'previews/pack.json', 'previews/images/m1-f4-l-pro.webp']
    expect(searchBuild(names.map((name) => ({ name })), SECRETS)).toEqual([])
  })
})

describe('searchBuild, coordinates', () => {
  const found = [{ file: 'assets/a.js', kind: 'the site’s coordinates' }]

  test.each([
    ['both in full', 'x={lat:41.23456,lon:-97.65432}'],
    ['both rounded to 2 places', '{"lat":41.23,"lon":-97.65}'],
    ['both truncated to 3 places', 'at(41.234,-97.654)'],
    ['both rounded to 3 places', 'at(41.235,-97.654)'],
    ['longitude first, no sign', '97.65 W, 41.23 N'],
    ['more places than the site has', 'a=41.2345600001,b=-97.6543199999'],
    ['latitude alone, to 4 places', 'lat=41.2346'],
    ['longitude alone, in full', 'v=-97.65432;'],
  ])('finds %s', (_, content) => {
    expect(hits(content)).toEqual(found)
  })

  test.each([
    ['one value alone to 2 places', 'dec=41.23'],
    ['one value alone to 3 places', 'ra=97.654'],
    ['a pair far apart', `a=41.23;${'x'.repeat(500)};b=97.65`],
    ['a pair that is near but not the same', '41.22,-97.66'],
    ['part of a longer number', '141.23456,297.65432'],
    ['the end of a number', '7.41.23456'],
    ['whole degrees', '41,-97'],
  ])('passes %s', (_, content) => {
    expect(hits(content)).toEqual([])
  })

  test('finds a longitude within a degree of Greenwich, written without its zero', () => {
    expect(hits('a(51.5012,-.1234)', { places: [{ lat: 51.50123, lon: -0.12345 }], trees: [] })).toEqual(found)
  })
  test('has nothing to find without private data', () => {
    expect(hits('41.23456,-97.65432', NOTHING)).toEqual([])
  })
  test('does not search the pictures', () => {
    expect(hits('41.23456,-97.65432', SECRETS, 'previews/images/a.webp')).toEqual([])
  })
  test('says nothing of the value', () => {
    expect(JSON.stringify(hits('41.23456,-97.65432'))).not.toMatch(/41|97/)
  })
})

describe('searchBuild, tree lines', () => {
  const found = [{ file: 'assets/a.js', kind: 'points of a tree line' }]
  const run = TREE.slice(1, 5)

  test.each([
    ['lines of the file', run.map((p) => p.join(',')).join('\r\n')],
    ['lines in a string', `t="${run.map((p) => p.join(' ')).join('\\n')}"`],
    ['objects', JSON.stringify(run.map(([az, alt]) => ({ az, alt })))],
    ['objects, height first', JSON.stringify(run.map(([az, alt]) => ({ alt, az })))],
    ['pairs, indented', JSON.stringify(run, null, 4)],
    ['minified', run.map(([az, alt]) => `{az:${az},alt:${alt}}`).join(',')],
  ])('finds %s', (_, content) => {
    expect(hits(content)).toEqual(found)
  })

  test.each([
    ['three points', JSON.stringify(TREE.slice(0, 3))],
    ['every other point', JSON.stringify([TREE[0], TREE[2], TREE[4]])],
    ['a run with one height changed', JSON.stringify([run[0], run[1], [run[2]?.[0], 3], run[3]])],
    ['the numbers far apart', run.flat().join(`;${'x'.repeat(200)};`)],
  ])('passes %s', (_, content) => {
    expect(hits(content)).toEqual([])
  })

  test('ignores a level stretch, which any list of numbers could hold', () => {
    const level = /** @type {[number, number][]} */ ([0, 1, 2, 3].map((az) => [az, 0]))
    expect(hits(JSON.stringify(level), { places: [], trees: [level] })).toEqual([])
  })
})

describe('hznPoints', () => {
  test('reads pairs and skips other lines', () => {
    expect(hznPoints('# trees\r\n0,21\n\n13 24.5\n')).toEqual([
      [0, 21],
      [13, 24.5],
    ])
  })
})

describe('readSecrets', () => {
  const site = { name: 'Made up', ...PLACE }
  const hzn = TREE.map((p) => p.join(',')).join('\n')

  test('finds nothing where there is no private data', () => {
    expect(readSecrets([dir])).toEqual({ places: [], trees: [] })
  })
  test('reads the setup file and horizon files', () => {
    write({ 'private/setup.json': JSON.stringify({ site }), 'private/a.hzn': hzn })
    expect(readSecrets([dir])).toEqual({ places: [PLACE], trees: [TREE] })
  })
  test('reads a horizon file at the root and an exported backup', () => {
    write({
      'yard.hzn': hzn,
      'me.zenithqueue.json': JSON.stringify({ settings: { site, horizons: [{ points: TREE.map(([az, alt]) => ({ az, alt })) }] } }),
    })
    const secrets = readSecrets([dir])
    expect(secrets.places).toEqual([PLACE])
    expect(secrets.trees).toEqual([TREE, TREE])
  })
  test('stops on a file it cannot read, without quoting it', () => {
    write({ 'private/setup.json': '{"lat": 41.23456,' })
    expect(() => readSecrets([dir])).toThrow(/setup\.json/)
    expect(() => readSecrets([dir])).not.toThrow(/41\.2/)
  })
})

describe('checkPack', () => {
  const image = { covers: [10, 10] }
  const targets = { m1: { signal: { ha: 0.5, oiii: 0.25, sii: 0 } }, south: {} }
  const committed = JSON.stringify({ targets: { m1: targets.m1.signal } })
  /** @param {unknown} images */
  const pack = (images, measured = targets) =>
    write({ 'pack/pack.json': JSON.stringify({ images, targets: measured }), 'pack/images/a.webp': 'x' })
  const check = (file = /** @type {string | null} */ (committed)) => checkPack(join(dir, 'pack'), file)

  test('passes a whole pack', () => {
    pack({ 'images/a.webp': image })
    expect(() => check()).not.toThrow()
  })
  test('stops without a pack', () => {
    expect(() => check()).toThrow(/pack/)
  })
  test('stops on a pack.json that is not JSON', () => {
    write({ 'pack/pack.json': '{' })
    expect(() => check()).toThrow(/read/)
  })
  test('stops on a pack with no images', () => {
    pack({})
    expect(() => check()).toThrow(/no images/)
  })
  test('stops on a missing image', () => {
    pack({ 'images/a.webp': image, 'images/b.webp': image })
    expect(() => check()).toThrow(/images\/b\.webp/)
  })
  test('stops on images without covers', () => {
    pack({ 'images/a.webp': {} })
    expect(() => check()).toThrow(/covers/)
  })
  test('stops when the pack’s brightness differs from the committed file', () => {
    pack({ 'images/a.webp': image }, { m1: { signal: { ha: 0.6, oiii: 0.25, sii: 0 } }, south: {} })
    expect(() => check()).toThrow(/1 target.*m1.*npm run signals/s)
  })
  test('stops when the commit has no signals file', () => {
    pack({ 'images/a.webp': image })
    expect(() => check(null)).toThrow(/signals\.json/)
  })
})

describe('checkEmail', () => {
  test('passes the noreply address', () => {
    expect(() => checkEmail('123+someone@users.noreply.github.com')).not.toThrow()
  })
  test.each(['someone@example.com', '', 'a@users.noreply.github.com.example.com'])(
    'stops on another, without printing it',
    (email) => {
      expect(() => checkEmail(email)).toThrow(/noreply/)
      if (email) expect(() => checkEmail(email)).not.toThrow(email)
    },
  )
})

describe('commitAndPush', () => {
  const author = { name: 'Some One', email: '1+one@users.noreply.github.com' }
  const source = 'c'.repeat(40)
  /** @param {string} at @param {string[]} args */
  const git = (at, ...args) => execFileSync('git', args, { cwd: at, encoding: 'utf8', stdio: 'pipe' }).trim()
  const env = { ...process.env }
  /** @type {string} */
  let remote
  /** @type {string} */
  let main

  beforeEach(() => {
    // A global ignore file that would drop the app's scripts, if it were heeded.
    write({ 'config': `[core]\n\texcludesFile = ${join(dir, 'ignore')}\n`, ignore: '*.js\n.nojekyll\n' })
    process.env.GIT_CONFIG_GLOBAL = join(dir, 'config')
    process.env.GIT_CONFIG_NOSYSTEM = '1'
    remote = join(dir, 'remote.git')
    git(dir, 'init', '-q', '--bare', '-b', 'main', remote)
    const seed = join(dir, 'seed')
    git(dir, 'clone', '-q', remote, seed)
    git(seed, '-c', `user.email=${author.email}`, '-c', 'user.name=x', 'commit', '-q', '--allow-empty', '-m', 'start')
    git(seed, 'push', '-q', 'origin', 'HEAD:main')
    main = git(remote, 'rev-parse', 'main')
  })
  afterEach(() => {
    process.env = { ...env }
  })

  /** @param {Record<string, string>} files @param {boolean} [push] */
  function publish(files, push = true) {
    rmSync(join(dir, 'dist'), { recursive: true, force: true })
    write(Object.fromEntries(Object.entries(files).map(([name, text]) => [`dist/${name}`, text])))
    addPagesFiles(join(dir, 'dist'))
    return commitAndPush({ dist: join(dir, 'dist'), remote, author, source, push })
  }
  const published = () => git(remote, 'ls-tree', '-r', '--name-only', 'gh-pages').split('\n')

  test('puts the build alone on gh-pages, as one commit with no history', () => {
    const commit = publish({ 'index.html': 'a', 'assets/app.js': 'b' })
    expect(git(remote, 'rev-parse', 'gh-pages')).toBe(commit)
    expect(git(remote, 'rev-list', '--count', 'gh-pages')).toBe('1')
    expect(published()).toEqual(['.nojekyll', 'CNAME', 'assets/app.js', 'index.html'])
    expect(git(remote, 'show', 'gh-pages:CNAME')).toBe('zenithqueue.jwc.dev')
    expect(git(remote, 'log', '-1', '--format=%ae %ce %s', 'gh-pages')).toBe(
      `${author.email} ${author.email} Publish ${source}`,
    )
  })
  test('changes no other branch', () => {
    publish({ 'index.html': 'a' })
    expect(git(remote, 'for-each-ref', '--format=%(refname)').split('\n')).toEqual([
      'refs/heads/gh-pages',
      'refs/heads/main',
    ])
    expect(git(remote, 'rev-parse', 'main')).toBe(main)
  })
  test('replaces the publish before', () => {
    publish({ 'index.html': 'a', 'old.js': 'b' })
    publish({ 'index.html': 'c' })
    expect(git(remote, 'rev-list', '--count', 'gh-pages')).toBe('1')
    expect(published()).toEqual(['.nojekyll', 'CNAME', 'index.html'])
  })
  test('leaves the build folder as it was', () => {
    publish({ 'index.html': 'a' })
    expect(existsSync(join(dir, 'dist/.git'))).toBe(false)
  })
  test('pushes nothing on a dry run', () => {
    expect(publish({ 'index.html': 'a' }, false)).toMatch(/^[0-9a-f]{40}$/)
    expect(git(remote, 'for-each-ref', '--format=%(refname)')).toBe('refs/heads/main')
  })
})
