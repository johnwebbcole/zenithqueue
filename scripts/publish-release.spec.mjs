/**
 * `npm run publish:web` from end to end, in a repository of its own: a bare one stands for GitHub,
 * and a `gh` of its own, first on the PATH, for the real one. Nothing here reaches the network.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'

const SCRIPTS = ['publish.mjs', 'release.mjs', 'offline-plugin.mjs', 'signals.mjs', 'sentry.mjs', 'analytics.mjs', 'env-settings.mjs', 'build-commit.mjs']
/** Made up, like the token's organization. */
const DSN = 'https://0123456789abcdef@o1.ingest.us.sentry.example/2'
const MEASUREMENT = 'G-MADEUP0001'
const TOKEN = `sntrys_${Buffer.from(JSON.stringify({ org: 'some-org' })).toString('base64')}_made-up`

/**
 * Keeps releases in a file, and tags them in the bare repository as GitHub would. It refuses a
 * call without GH_REPO naming this project.
 */
const GH = `#!${process.execPath}
const { appendFileSync, readFileSync, writeFileSync } = require('node:fs')
const { execFileSync } = require('node:child_process')
const args = process.argv.slice(2)
const state = JSON.parse(readFileSync(process.env.FAKE_STATE, 'utf8'))
const fail = (message) => {
  console.error(message)
  process.exit(1)
}
const option = (name) => args[args.indexOf(name) + 1]
const notes = args.includes('--notes-file') ? readFileSync(option('--notes-file'), 'utf8') : undefined
appendFileSync(process.env.FAKE_CALLS, JSON.stringify({ args, notes }) + '\\n')
if (process.env.GH_REPO !== 'johnwebbcole/zenithqueue') fail('wrong repository')
if (state.signedOut) fail('To get started with GitHub CLI, please run:  gh auth login\\naccount details')
if (args[0] === 'api') console.log(String(state.push))
else if (args[0] === 'run' && args[1] === 'list') console.log(JSON.stringify([{
  databaseId: 7, headSha: option('--commit'), workflowName: 'pages-build-deployment',
  status: 'completed', conclusion: 'success', url: 'https://github.com/johnwebbcole/zenithqueue/actions/runs/7',
}]))
else if (args[1] === 'list') console.log(JSON.stringify(state.releases.map((tagName) => ({ tagName }))))
else if (args[1] === 'create') {
  if (state.createFails) fail('HTTP 502: Bad Gateway')
  execFileSync('git', ['--git-dir', process.env.FAKE_REMOTE, 'tag', args[2], option('--target')])
  state.releases.push(args[2])
  writeFileSync(process.env.FAKE_STATE, JSON.stringify(state))
  console.log('https://github.com/johnwebbcole/zenithqueue/releases/tag/' + args[2])
} else fail('unexpected call')
`

/**
 * Stands for the site, loaded ahead of the script: it serves what is on gh-pages. With FAKE_STALE
 * it never changes, and time passes at once. It also stands for Sentry, and writes down what it is sent.
 */
const SITE = `import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
const page = () => execFileSync('git', ['--git-dir', process.env.FAKE_REMOTE, 'show', 'gh-pages:index.html'], { encoding: 'utf8', stdio: 'pipe' })
globalThis.fetch = async (url, init) => {
  if (new URL(url).hostname === 'us.sentry.example') {
    const name = init.body instanceof FormData ? init.body.get('name') : JSON.parse(init.body).version
    appendFileSync(process.env.FAKE_CALLS + '-sentry', name + '\\n')
    return new Response('{}', { status: Number(process.env.FAKE_UPLOAD ?? 201) })
  }
  if (process.env.FAKE_STALE) return new Response('<script type="module" src="/assets/index-old.js"></script>')
  try {
    return new Response(page())
  } catch {
    return new Response('', { status: 404 })
  }
}
if (process.env.FAKE_STALE) {
  let now = Date.now()
  const timeout = globalThis.setTimeout
  Date.now = () => now
  globalThis.setTimeout = (run, ms) => {
    now += ms
    return timeout(run, 0)
  }
}
`

/** Stands for the app's build: it writes down the version it was given, and every variable it has for Sentry or Analytics. */
const BUILD = `const { mkdirSync, writeFileSync } = require('node:fs')
mkdirSync('dist/previews', { recursive: true })
const version = process.env.ZENITHQUEUE_VERSION ?? 'unset'
writeFileSync('dist/index.html', 'version=' + version + ' <script type="module" src="/assets/index-' + version + '.js"></script>')
writeFileSync('dist/sw.js', JSON.stringify(Object.entries(process.env).filter(([name]) => /SENTRY|_GA_/.test(name))))
if (process.env.ZENITHQUEUE_SOURCE_MAPS) {
  mkdirSync('dist/assets')
  writeFileSync('dist/assets/index-' + version + '.js', 'x')
  writeFileSync('dist/assets/index-' + version + '.js.map', '{}')
}
writeFileSync('dist/previews/pack.json', '{}')
`
/** Fails if any of them reaches a step other than the build. */
const UNSET = 'node -e "process.exit(Object.keys(process.env).some((name) => /ZENITHQUEUE_|SENTRY|_GA_/.test(name)) ? 1 : 0)"'

/** @type {string} */
let dir
/** @type {string} */
let remote
/** @type {string} */
let work
/** @type {NodeJS.ProcessEnv} */
let env

/** @param {string} path under `dir` @param {string} content */
function write(path, content) {
  mkdirSync(dirname(join(dir, path)), { recursive: true })
  writeFileSync(join(dir, path), content)
}

/** @param {string} at @param {string[]} args */
const git = (at, ...args) => execFileSync('git', args, { cwd: at, env, encoding: 'utf8', stdio: 'pipe' }).trim()

/** @param {string} subject  of a new commit on main @returns {string} the commit */
function land(subject) {
  git(work, 'commit', '-q', '--allow-empty', '-m', subject)
  git(work, 'push', '-q', 'origin', 'HEAD:main')
  return git(work, 'rev-parse', 'HEAD')
}

/** @param {Record<string, unknown>} changes  to what the stand-in `gh` holds */
function gh(changes) {
  const state = JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8'))
  write('state.json', JSON.stringify({ ...state, ...changes }))
}

/** @returns {{ args: string[], notes?: string }[]} the `gh release create` calls so far */
function creations() {
  return readFileSync(join(dir, 'calls'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => /** @type {{ args: string[], notes?: string }} */ (JSON.parse(line)))
    .filter(({ args }) => args[1] === 'create')
}

/** @param {string[]} args */
function publish(...args) {
  const site = pathToFileURL(join(dir, 'site.mjs')).href
  const run = spawnSync(process.execPath, ['--import', site, 'scripts/publish.mjs', ...args], { cwd: work, env, encoding: 'utf8' })
  return { status: run.status, output: run.stdout + run.stderr }
}

const refs = () => git(remote, 'for-each-ref', '--format=%(refname)').split('\n')
const live = () => git(remote, 'show', 'gh-pages:index.html').split(' ')[0]

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'publish-release-spec-'))
  remote = join(dir, 'remote.git')
  work = join(dir, 'work')
  // Without what a hook or `npm run` sets, which would point git and npm at the real project.
  env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(GIT_|GH_|npm_|ZENITHQUEUE_|VITE_|SENTRY_)/.test(name)))
  Object.assign(env, {
    PATH: `${join(dir, 'bin')}${delimiter}${process.env.PATH}`,
    GIT_CONFIG_GLOBAL: join(dir, 'config'),
    GIT_CONFIG_NOSYSTEM: '1',
    FAKE_STATE: join(dir, 'state.json'),
    FAKE_CALLS: join(dir, 'calls'),
    FAKE_REMOTE: remote,
  })
  write('config', '[user]\n\tname = Some One\n\temail = 1+one@users.noreply.github.com\n')
  write('calls', '')
  write('state.json', JSON.stringify({ push: true, releases: [] }))
  write('site.mjs', SITE)
  write('bin/gh', GH)
  chmodSync(join(dir, 'bin/gh'), 0o755)

  git(dir, 'init', '-q', '--bare', '-b', 'main', remote)
  git(dir, 'clone', '-q', remote, work)
  const scripts = { typecheck: UNSET, 'test:unit': UNSET, build: 'node build.cjs' }
  const named = { name: 'fixture', version: '0.1.0' }
  write('work/package.json', JSON.stringify({ ...named, scripts }))
  write('work/package-lock.json', JSON.stringify({ ...named, lockfileVersion: 3, requires: true, packages: { '': named } }))
  write('work/build.cjs', BUILD)
  write('work/.gitignore', 'dist\nscripts\ntools\nprivate\n.env.local\n')
  write('work/src/data/signals.json', JSON.stringify({ targets: {} }))
  write('work/tools/previews/pack/pack.json', JSON.stringify({ images: { 'a.webp': { covers: [1, 1] } }, targets: {} }))
  write('work/tools/previews/pack/a.webp', 'x')
  mkdirSync(join(work, 'scripts'))
  for (const name of SCRIPTS) {
    copyFileSync(fileURLToPath(new URL(name, import.meta.url)), join(work, 'scripts', name))
  }
  mkdirSync(join(work, 'src/core'))
  for (const name of ['errorReport.js', 'pageView.js']) {
    copyFileSync(fileURLToPath(new URL(`../src/core/${name}`, import.meta.url)), join(work, 'src/core', name))
  }
  git(work, 'add', '--all')
  git(work, 'commit', '-q', '-m', 'Start')
  git(work, 'push', '-q', 'origin', 'HEAD:main')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('publish:web and releases', { timeout: 60_000 }, () => {
  test('a dry run shows the version and notes, and creates nothing', () => {
    const { status, output } = publish('--dry-run')
    expect(output).toContain('v0.1.0')
    expect(output).toMatch(/first release/i)
    expect(output).toContain('no ZENITHQUEUE_SENTRY_DSN, so this build reports no errors')
    expect(output).toContain('no ZENITHQUEUE_GA_MEASUREMENT_ID, so this build counts no visits')
    expect(status).toBe(0)
    expect(creations()).toEqual([])
    expect(refs()).toEqual(['refs/heads/main'])
  })

  test('releases what it published, with the version the build was given', () => {
    const source = git(work, 'rev-parse', 'HEAD')
    const first = publish()
    expect(first.status).toBe(0)
    expect(first.output).toContain('/releases/tag/v0.1.0')
    expect(first.output).toContain(`https://zenithqueue.jwc.dev is live with ${source}`)
    expect(live()).toBe('version=0.1.0')
    expect(creations()[0]?.args).toEqual([
      'release', 'create', 'v0.1.0', '--target', source, '--title', 'v0.1.0', '--notes-file', expect.any(String),
    ])
    expect(git(remote, 'rev-parse', 'v0.1.0')).toBe(source)

    // The same commit again: the same version, and no second release.
    const again = publish()
    expect(again.status).toBe(0)
    expect(again.output).toMatch(/v0\.1\.0 already has a release/)
    expect(live()).toBe('version=0.1.0')
    expect(creations()).toHaveLength(1)

    // Newer commits: the next version, listing them newest first, from the tags on the remote.
    land('Add a `thing` for $(whoami) (#1) (#2)')
    const newest = land('Thank @someone (#3)')
    git(work, 'tag', 'v9.9.9')
    expect(publish().status).toBe(0)
    expect(live()).toBe('version=0.1.1')
    expect(creations()[1]?.args[2]).toBe('v0.1.1')
    expect(creations()[1]?.notes?.split('\n').filter((line) => line.startsWith('- '))).toEqual([
      '- Thank @\u200bsomeone (#3)',
      '- Add a `thing` for $(whoami) (#1) (#2)',
    ])
    expect(git(remote, 'rev-parse', 'v0.1.1')).toBe(newest)
    expect(git(work, 'status', '--porcelain')).toBe('')
  })

  test.each([
    ['signed out', { signedOut: true }, /gh auth login/],
    ['unable to write', { push: false }, /can’t write/],
  ])('publishes nothing when gh is %s', (_, state, message) => {
    gh(state)
    const { status, output } = publish()
    expect(status).toBe(1)
    expect(output).toMatch(message)
    expect(output).not.toContain('account details')
    expect(output).not.toContain('building')
    expect(refs()).toEqual(['refs/heads/main'])
  })

  test('makes no release when the push fails', () => {
    write('remote.git/hooks/pre-receive', '#!/bin/sh\ncase "$(cat)" in *gh-pages*) exit 1;; esac\n')
    chmodSync(join(remote, 'hooks/pre-receive'), 0o755)
    const { status } = publish()
    expect(status).toBe(1)
    expect(creations()).toEqual([])
    expect(refs()).toEqual(['refs/heads/main'])
  })

  test('ends with an error when the site doesn’t change, saying what did happen', () => {
    env.FAKE_STALE = '1'
    const { status, output } = publish()
    expect(status).toBe(1)
    expect(output).toMatch(/push to gh-pages and the release v0\.1\.0 did happen.*wasn’t seen/s)
    expect(output).toContain('/actions/runs/7')
    expect(output).not.toMatch(/published|is live/)
    expect(creations()).toHaveLength(1)
    expect(live()).toBe('version=0.1.0')
  })

  test('says only that it pushed when the release fails, and makes it the next time', () => {
    gh({ createFails: true })
    const failed = publish()
    expect(failed.status).toBe(1)
    expect(failed.output).toMatch(/pushed to gh-pages.*release v0\.1\.0 isn’t.*again/s)
    expect(failed.output).not.toMatch(/published|is live/)
    expect(failed.output).toContain('HTTP 502')
    expect(live()).toBe('version=0.1.0')

    gh({ createFails: false })
    expect(publish().status).toBe(0)
    expect(git(remote, 'rev-parse', 'v0.1.0')).toBe(git(work, 'rev-parse', 'HEAD'))
    expect(live()).toBe('version=0.1.0')
  })

  test('stops before building when the last release is not in the commit to publish', () => {
    git(work, 'checkout', '-q', '-b', 'aside')
    git(work, 'commit', '-q', '--allow-empty', '-m', 'Aside')
    git(work, 'push', '-q', 'origin', 'HEAD:refs/tags/v0.1.0')
    git(work, 'checkout', '-q', 'main')
    gh({ releases: ['v0.1.0'] })
    land('Onward')
    const { status, output } = publish()
    expect(status).toBe(1)
    expect(output).toMatch(/v0\.1\.0.*isn’t part of/)
    expect(output).not.toContain('building')
    expect(creations()).toEqual([])
    expect(refs()).not.toContain('refs/heads/gh-pages')
  })
})

describe('publish:web and Sentry', { timeout: 60_000 }, () => {
  const sent = () => {
    try {
      return readFileSync(join(dir, 'calls-sentry'), 'utf8').split('\n').filter(Boolean)
    } catch {
      return []
    }
  }
  const published = () => git(remote, 'ls-tree', '-r', '--name-only', 'gh-pages').split('\n')
  /** What the build was given for Sentry. */
  const given = () => JSON.parse(git(remote, 'show', 'gh-pages:sw.js'))
  const release = () => `zenithqueue@0.1.0+${git(work, 'rev-parse', '--short', 'HEAD')}`

  test('the DSN reaches the build, and without a token it says that traces won’t be readable', () => {
    write('work/.env.local', `ZENITHQUEUE_SENTRY_DSN=${DSN}\n`)
    const { status, output } = publish()
    expect(output).toContain('won’t be readable')
    expect(status).toBe(0)
    expect(given()).toEqual([['VITE_SENTRY_DSN', DSN]])
    expect(sent()).toEqual([])
  })

  test('with a token the maps go to Sentry and not to the site, and the token goes nowhere else', () => {
    write('work/.env.local', `ZENITHQUEUE_SENTRY_DSN=${DSN}\n`)
    // From the environment, which every step would otherwise be given.
    env.SENTRY_AUTH_TOKEN = TOKEN
    const { status, output } = publish()
    expect(status).toBe(0)
    expect(output).toContain(`source maps of 1 scripts to Sentry for ${release()}`)
    expect(output).not.toContain(TOKEN)
    expect(given()).toEqual([['VITE_SENTRY_DSN', DSN]])
    expect(sent()).toEqual([release(), '~/assets/index-0.1.0.js', '~/assets/index-0.1.0.js.map'])
    expect(published()).toContain('assets/index-0.1.0.js')
    expect(published().filter((name) => name.endsWith('.map'))).toEqual([])
  })

  test('a dry run sends Sentry nothing', () => {
    write('work/.env.local', `ZENITHQUEUE_SENTRY_DSN=${DSN}\nSENTRY_AUTH_TOKEN=${TOKEN}\n`)
    const { status, output } = publish('--dry-run')
    expect(status).toBe(0)
    expect(output).toContain('no source maps sent')
    expect(sent()).toEqual([])
  })

  test('when Sentry refuses the maps it still publishes, without them, and says so', () => {
    write('work/.env.local', `ZENITHQUEUE_SENTRY_DSN=${DSN}\nSENTRY_AUTH_TOKEN=${TOKEN}\n`)
    env.FAKE_UPLOAD = '401'
    const { status, output } = publish()
    expect(status).toBe(0)
    expect(output).toMatch(/won’t be readable: Sentry answered 401/)
    expect(output).not.toContain(TOKEN)
    expect(published().filter((name) => name.endsWith('.map'))).toEqual([])
  })

  test('a map holding personal data goes nowhere', () => {
    write('work/.env.local', `ZENITHQUEUE_SENTRY_DSN=${DSN}\nSENTRY_AUTH_TOKEN=${TOKEN}\n`)
    write('work/private/setup.json', JSON.stringify({ site: { lat: 41.88, lon: -87.63 } }))
    write('work/build.cjs', BUILD.replace("'{}')\n}", "'at 41.88,-87.63')\n}"))
    git(work, 'add', 'build.cjs')
    land('Say too much')
    const { status, output } = publish()
    expect(status).toBe(1)
    expect(output).toMatch(/index-0\.1\.0\.js\.map: the site’s coordinates/)
    expect(sent()).toEqual([])
    expect(refs()).toEqual(['refs/heads/main'])
  })

  test('stops before building on a DSN that isn’t one', () => {
    write('work/.env.local', 'ZENITHQUEUE_SENTRY_DSN=https://oops.example/2\n')
    const { status, output } = publish()
    expect(status).toBe(1)
    expect(output).toContain('ZENITHQUEUE_SENTRY_DSN isn’t')
    expect(output).not.toMatch(/oops|building/)
  })
})

describe('publish:web and Google Analytics', { timeout: 60_000 }, () => {
  /** What the build was given. */
  const given = () => JSON.parse(git(remote, 'show', 'gh-pages:sw.js'))

  test.each([
    ['the settings file', () => write('work/.env.local', `ZENITHQUEUE_GA_MEASUREMENT_ID=${MEASUREMENT}\n`)],
    ['the environment', () => void (env.ZENITHQUEUE_GA_MEASUREMENT_ID = MEASUREMENT)],
  ])('the measurement ID in %s reaches the build, and no other step', (_, set) => {
    set()
    // Only this script gives a build the ID, so one already under Vite's name is dropped.
    env.VITE_GA_MEASUREMENT_ID = 'G-SOMEONEELSE'
    const { status, output } = publish()
    expect(status).toBe(0)
    expect(output).not.toMatch(/counts no visits/)
    expect(given()).toEqual([['VITE_GA_MEASUREMENT_ID', MEASUREMENT]])
  })

  test('without an ID the build is given none', () => {
    env.VITE_GA_MEASUREMENT_ID = 'G-SOMEONEELSE'
    expect(publish().status).toBe(0)
    expect(given()).toEqual([])
  })

  test('stops before building on an ID that isn’t one, without printing it', () => {
    write('work/.env.local', 'ZENITHQUEUE_GA_MEASUREMENT_ID=UA-31415-9\n')
    const { status, output } = publish()
    expect(status).toBe(1)
    expect(output).toContain('ZENITHQUEUE_GA_MEASUREMENT_ID isn’t')
    expect(output).not.toMatch(/31415|building/)
  })
})
