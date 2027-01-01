/**
 * `npm run publish:web`: put the app at https://zenithqueue.jwc.dev. It builds origin/main in a
 * temporary checkout, never the working folder, adds this machine's preview pack, searches the
 * result for personal data, sends its source maps to Sentry, and force-pushes the rest to gh-pages as
 * one commit with no history. Then it makes a GitHub release for that version, which needs `gh` signed
 * in, and waits for the site to serve the new build, re-running GitHub's deploy once if that fails.
 * `--dry-run` does everything but sending the maps, the push and the release, and shows the release's
 * notes.
 */
import { execFileSync, spawn } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { releaseName } from '../src/core/errorReport.js'
import { readMeasurementId } from './analytics.mjs'
import { buildCommit } from './build-commit.mjs'
import { PERSONAL } from './offline-plugin.mjs'
import { planRelease, releaseNotes } from './release.mjs'
import { readSentrySettings, removeMaps, uploadMaps } from './sentry.mjs'
import { SIGNALS, differingSignals } from './signals.mjs'

const DOMAIN = 'zenithqueue.jwc.dev'
/** Where the releases go. `gh` is told, so it never picks another. */
const REPOSITORY = 'johnwebbcole/zenithqueue'
/** The only ref this script ever pushes to. */
const TARGET = 'refs/heads/gh-pages'
const PACK = 'tools/previews/pack'
/** The workflow GitHub runs itself to deploy gh-pages. */
const DEPLOY = 'pages-build-deployment'
/** How long the site gets to serve a new build, and again after a re-run of the deploy. */
const WAIT = 3 * 60_000
/** How long between looks at the site. */
const EVERY = 10_000

/** Files whose content is searched. The rest are searched by name only. */
const TEXT = /(\.(js|mjs|css|html|json|map|webmanifest|svg|txt|md|xml|csv)|(^|\/)[^./]+)$/i
/** Personal files the offline plugin doesn't name: the tree line's own name, and renamed exports. */
const PERSONAL_NAME = /(^|\/)(back ?yard[^/]*|zenithqueue-[^/]*\.json)$/i
/** Exported settings, which hold the site and tree lines. */
const EXPORT = /(\.zenithqueue\.json|^zenithqueue-.*\.json)$/i
/** A latitude and longitude this many characters apart, or fewer, count as a pair. */
const NEAR = 200
/** Decimal places a pair needs to count. */
const PAIR_PLACES = 2
/** Decimal places one value needs to count on its own, about 11 m on the ground. */
const LONE_PLACES = 4
/** Points in a row that make a tree line recognizable. */
const RUN = 4
/** The most characters between one number of a tree line and the next. */
const GAP = 60
/** A number that isn't the tail of another. A minifier writes 0.5 as .5. */
const NUMBER = /(?<![\d.])-?(?:\d+(?:\.\d+)?|\.\d+)/g

/** @typedef {{ lat: number, lon: number }} Place */
/** @typedef {[az: number, alt: number][]} Tree */
/** @typedef {{ places: Place[], trees: Tree[] }} Secrets  what must not be published */
/** @typedef {{ name: string, content?: string }} SearchFile  `name` is relative to dist/ */
/** @typedef {{ file: string, kind: string }} Hit */

/**
 * @param {string} text  a horizon file
 * @returns {Tree} its "direction altitude" lines, in the file's order
 */
export function hznPoints(text) {
  /** @type {Tree} */
  const points = []
  for (const line of text.split(/\r?\n/)) {
    const [az = NaN, alt = NaN, ...rest] = line.trim().split(/[,;\s]+/).map((part) => (part ? Number(part) : NaN))
    if (!rest.length && Number.isFinite(az) && Number.isFinite(alt)) points.push([az, alt])
  }
  return points
}

/**
 * Collect every site and tree line in a parsed JSON file.
 * @param {unknown} value
 * @param {Secrets} into
 * @returns {void}
 */
function collect(value, into) {
  if (!value || typeof value !== 'object') return
  if (Array.isArray(value)) {
    /** @type {Tree} */
    const points = value.flatMap((item) =>
      typeof item?.az === 'number' && typeof item?.alt === 'number' ? [[item.az, item.alt]] : [],
    )
    if (points.length >= RUN) into.trees.push(points)
  } else {
    const object = /** @type {Record<string, unknown>} */ (value)
    const lat = object.lat ?? object.latitude
    const lon = object.lon ?? object.lng ?? object.longitude
    if (typeof lat === 'number' && typeof lon === 'number') into.places.push({ lat, lon })
  }
  for (const item of Object.values(value)) collect(item, into)
}

/**
 * The sites and tree lines kept on this machine: in private/, and in horizon files and exported
 * settings beside it.
 * @param {string[]} folders  project folders to look in
 * @returns {Secrets}
 * @throws {Error} naming a file that can't be read, and nothing of what it holds
 */
export function readSecrets(folders) {
  /** @type {Set<string>} */
  const paths = new Set()
  for (const folder of folders) {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (!entry.isDirectory() && (/\.hzn$/i.test(entry.name) || EXPORT.test(entry.name))) {
        paths.add(join(folder, entry.name))
      }
    }
    const hidden = join(folder, 'private')
    if (!existsSync(hidden)) continue
    for (const entry of readdirSync(hidden, { recursive: true, withFileTypes: true })) {
      if (!entry.isDirectory() && /\.(hzn|json)$/i.test(entry.name)) paths.add(join(entry.parentPath, entry.name))
    }
  }
  /** @type {Secrets} */
  const secrets = { places: [], trees: [] }
  for (const path of paths) {
    try {
      const text = readFileSync(path, 'utf8')
      if (/\.json$/i.test(path)) collect(JSON.parse(text), secrets)
      else secrets.trees.push(hznPoints(text))
    } catch {
      // A parser's own message quotes the file.
      throw new Error(`Can't read ${path}, so the build can't be searched for what it holds`)
    }
  }
  return secrets
}

/**
 * Whether a number as written is this coordinate, to as many places as both have.
 * @param {string} written  without its sign
 * @param {number} value
 * @returns {number} the places that agree, or 0
 */
function agrees(written, value) {
  const places = written.length - written.indexOf('.') - 1
  const size = Math.abs(value)
  const known = Math.max(PAIR_PLACES, (String(size).split('.')[1] ?? '').length)
  const both = Math.min(places, known)
  if (both < PAIR_PLACES) return 0
  const scale = 10 ** both
  const held = Math.round(Number(written) * scale)
  const exact = size * scale
  // Rounded or cut short. The small amount covers binary fractions.
  const wanted = [Math.round(exact), Math.floor(exact + 1e-6)]
  const cut = Math.floor(Number(written) * scale + 1e-6)
  return wanted.includes(held) || (places > known && wanted.includes(cut)) ? both : 0
}

/**
 * @param {string} content
 * @param {Place} place
 * @returns {boolean} whether it holds the place: both coordinates close together, or one precisely
 */
function holdsPlace(content, { lat, lon }) {
  /** @type {number[]} */
  const lats = []
  /** @type {number[]} */
  const lons = []
  for (const match of content.matchAll(/(?<![\d.])(?:\d+\.\d+|\.\d+)/g)) {
    const north = agrees(match[0], lat)
    const east = agrees(match[0], lon)
    if (Math.max(north, east) >= LONE_PLACES) return true
    if (north) lats.push(match.index)
    if (east) lons.push(match.index)
  }
  return lats.some((a) => lons.some((b) => a !== b && Math.abs(a - b) <= NEAR))
}

/**
 * Every run of RUN points in a tree line, as the numbers it would be written with. Both the file's
 * order and by direction, and either number of a pair first. A level run is left out, since lists
 * of numbers that have nothing to do with trees can hold one.
 * @param {Tree[]} trees
 * @returns {Map<number, number[][]>} by first number
 */
function runsOf(trees) {
  /** @type {Map<number, number[][]>} */
  const runs = new Map()
  for (const tree of trees) {
    for (const points of [tree, [...tree].sort((a, b) => a[0] - b[0])]) {
      for (let start = 0; start + RUN <= points.length; start++) {
        const run = points.slice(start, start + RUN)
        if (new Set(run.map(([, alt]) => alt)).size < 2) continue
        for (const numbers of [run.flat(), run.flatMap(([az, alt]) => [alt, az])]) {
          const first = /** @type {number} */ (numbers[0])
          const same = runs.get(first) ?? []
          runs.set(first, same)
          same.push(numbers)
        }
      }
    }
  }
  return runs
}

/**
 * @param {string} content
 * @param {Map<number, number[][]>} runs
 * @returns {boolean} whether any run's numbers follow one another in it
 */
function holdsRun(content, runs) {
  if (!runs.size) return false
  const found = Array.from(content.matchAll(NUMBER), (match) => ({
    value: Number(match[0]),
    start: match.index,
    end: match.index + match[0].length,
  }))
  return found.some((first, i) =>
    runs.get(first.value)?.some((numbers) =>
      numbers.every((value, j) => {
        const next = found[i + j]
        return next?.value === value && (!j || next.start - (found[i + j - 1]?.end ?? 0) <= GAP)
      }),
    ),
  )
}

/**
 * Search a build for personal data.
 * @param {SearchFile[]} files  everything to be published
 * @param {Secrets} secrets
 * @returns {Hit[]} the file and the kind of each find, never what was found
 */
export function searchBuild(files, { places, trees }) {
  const runs = runsOf(trees)
  return files.flatMap(({ name, content }) => {
    /** @type {string[]} */
    const kinds = []
    if (PERSONAL.test(name) || PERSONAL_NAME.test(name)) kinds.push('a personal file')
    if (content !== undefined && TEXT.test(name)) {
      if (places.some((place) => holdsPlace(content, place))) kinds.push('the site’s coordinates')
      if (holdsRun(content, runs)) kinds.push('points of a tree line')
    }
    return kinds.map((kind) => ({ file: name, kind }))
  })
}

/**
 * @param {string} folder  a build
 * @returns {SearchFile[]} every file in it, with the text of those searched by content
 */
function builtFiles(folder) {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => {
      const path = join(entry.parentPath, entry.name)
      const name = relative(folder, path).split(sep).join('/')
      return TEXT.test(name) ? { name, content: readFileSync(path, 'utf8') } : { name }
    })
}

/**
 * Publishing without the whole pack would take pictures off the live site. One measured differently
 * from the app's brightness file would show pictures the scores don't go with.
 * @param {string} folder  the pack's
 * @param {string | null} signals  the brightness file in the commit being published, or null when
 *   it has none
 * @returns {void}
 * @throws {Error} if the pack is missing, unreadable, incomplete, older than `covers`, or measures
 *   other brightness than the file
 */
export function checkPack(folder, signals) {
  const file = join(folder, 'pack.json')
  if (!existsSync(file)) throw new Error(`There is no preview pack at ${folder}. Make one with: npm run previews`)
  /** @type {import('./signals.mjs').MeasuredPack} */
  let pack
  /** @type {[string, { covers?: unknown }][]} */
  let images
  try {
    pack = JSON.parse(readFileSync(file, 'utf8'))
    images = Object.entries(/** @type {{ images: Record<string, { covers?: unknown }> }} */ (/** @type {unknown} */ (pack)).images)
  } catch {
    throw new Error(`Can't read the images listed in ${file}`)
  }
  if (!images.length) throw new Error(`${file} lists no images`)
  const missing = images.filter(([name]) => !statSync(join(folder, name), { throwIfNoEntry: false })?.isFile())
  if (missing.length) throw new Error(`The preview pack lacks ${missing.length} of its images, such as ${missing[0]?.[0]}`)
  if (images.some(([, image]) => !Array.isArray(image?.covers))) {
    throw new Error('The preview pack is an old one, with images lacking `covers`. Make it again with: npm run previews')
  }
  if (signals === null) throw new Error(`The commit to publish has no ${SIGNALS}. Make it with npm run signals, and merge it first.`)
  const differing = differingSignals(pack, JSON.parse(signals))
  if (differing.length) {
    throw new Error(
      `The preview pack’s brightness differs from ${SIGNALS} in the commit to publish, for ${differing.length} ` +
        `${differing.length === 1 ? 'target' : 'targets'}, such as ${differing[0]}. If the pack is right, run ` +
        'npm run signals and merge the file. If not, make the pack again with npm run previews.',
    )
  }
}

/**
 * The published commit is public, so it must not carry a personal address.
 * @param {string} email
 * @returns {void}
 * @throws {Error} without printing the address
 */
export function checkEmail(email) {
  if (!/^[^@\s]+@users\.noreply\.github\.com$/i.test(email)) {
    throw new Error('git config user.email is not a users.noreply.github.com address. Set it to your GitHub noreply one.')
  }
}

/**
 * What GitHub Pages needs beside the app: without CNAME a publish clears the custom domain.
 * @param {string} dist
 * @returns {void}
 */
export function addPagesFiles(dist) {
  writeFileSync(join(dist, 'CNAME'), `${DOMAIN}\n`)
  writeFileSync(join(dist, '.nojekyll'), '')
}

/**
 * Commit a folder, with no parent, and force it onto gh-pages.
 * @param {{ dist: string, remote: string, author: { name: string, email: string }, source: string,
 *   push: boolean }} options  `source` is the commit that was built
 * @returns {string} the new commit
 */
export function commitAndPush({ dist, remote, author, source, push }) {
  // Its own repository, outside the folder, so nothing of the owner's can be pushed by mistake.
  const repository = mkdtempSync(join(tmpdir(), 'zenithqueue-pages-'))
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: author.name,
    GIT_AUTHOR_EMAIL: author.email,
    GIT_COMMITTER_NAME: author.name,
    GIT_COMMITTER_EMAIL: author.email,
  }
  // No hooks: the pre-push one would refuse this commit, and the checks have run.
  const settings = ['core.hooksPath', 'core.excludesFile', 'core.attributesFile'].flatMap((key) => ['-c', `${key}=/dev/null`])
  /** @param {string[]} args */
  const git = (...args) =>
    execFileSync('git', [...settings, '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', `--git-dir=${repository}`, `--work-tree=${dist}`, ...args], {
      cwd: dist,
      env,
      encoding: 'utf8',
      stdio: ['inherit', 'pipe', 'pipe'],
    }).trim()
  try {
    git('init', '--quiet', '--template=')
    // Forced, so no ignore rule can leave a file out.
    git('add', '--all', '--force')
    git('commit', '--quiet', '-m', `Publish ${source}`)
    const commit = git('rev-parse', 'HEAD')
    if (push) git('push', '--quiet', '--force', '--no-follow-tags', remote, `${commit}:${TARGET}`)
    return commit
  } finally {
    rmSync(repository, { recursive: true, force: true })
  }
}

/**
 * @param {string} html  a built index.html
 * @returns {string | null} the address of the script it loads, which names what was built
 */
export function scriptOf(html) {
  return /<script type="module"[^>]*? src="([^"]+)"/.exec(html)?.[1] ?? null
}

/**
 * The site's index.html by an address its cache hasn't seen. The cache in front of GitHub Pages
 * ignores a query, but keeps a path with letters percent-encoded apart, and serves the same file.
 * @param {number} pick  which of the 10 letters to encode, as bits: 1 to 1023
 * @returns {string}
 */
export function pageAddress(pick) {
  const name = Array.from('index.html', (letter, i) => (pick & (1 << i) ? `%${letter.charCodeAt(0).toString(16)}` : letter))
  return `https://${DOMAIN}/${name.join('')}`
}

/** @typedef {(url: string, init?: RequestInit) => Promise<{ ok: boolean, text: () => Promise<string> }>} Get */

/**
 * @param {Get} [get]  `fetch`
 * @returns {Promise<string | null>} the script the site's page loads now, or null if it can't be seen
 */
export async function servedScript(get = fetch) {
  try {
    const response = await get(pageAddress(1 + Math.floor(Math.random() * 1023)), {
      cache: 'no-store',
      signal: AbortSignal.timeout(EVERY),
    })
    return response.ok ? scriptOf(await response.text()) : null
  } catch {
    return null
  }
}

/** @typedef {{ databaseId: number, headSha: string, workflowName: string, status: string,
 *   conclusion: string, url: string }} Run  as `gh run list` gives it */

/**
 * @param {(args: string[]) => string} gh
 * @param {string} commit  on gh-pages
 * @returns {Run | null} GitHub's deploy of that commit, or null if it can't be seen
 */
function deployRun(gh, commit) {
  try {
    const runs = /** @type {Run[]} */ (
      JSON.parse(gh(['run', 'list', '--commit', commit, '--json', 'databaseId,headSha,workflowName,status,conclusion,url']))
    )
    return runs.find((run) => run.headSha === commit && run.workflowName === DEPLOY) ?? null
  } catch {
    return null
  }
}

/**
 * Wait for the site to serve what was just pushed. If GitHub's deploy of it fails, its failed job
 * is run again, once.
 * @param {object} options
 * @param {string} options.commit  the one pushed to gh-pages
 * @param {string} options.script  the one the new build's page loads
 * @param {boolean} options.trustSite  false when the site may have served `script` before the push,
 *   so the deploy must have succeeded too
 * @param {string} options.done  what did happen, to start the error with
 * @param {(args: string[]) => string} options.gh
 * @param {Get} [options.get]
 * @param {(ms: number) => Promise<unknown>} [options.wait]
 * @param {() => number} [options.now]
 * @param {(line: string) => void} [options.log]
 * @returns {Promise<void>}
 * @throws {Error} if the new build isn't seen in time, linking to the deploy
 */
export async function waitUntilLive({
  commit,
  script,
  trustSite,
  done,
  gh,
  get,
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = Date.now,
  log = console.log,
}) {
  let deadline = now() + WAIT
  /** @type {Run | null} */
  let run = null
  let tried = false
  let outcome = ''
  for (;;) {
    const served = (await servedScript(get)) === script
    if (served && trustSite) return
    run = deployRun(gh, commit) ?? run
    if (served && run?.conclusion === 'success') return
    // The list can show the failure for a while after the re-run, which `tried` passes over.
    if (!tried && run?.status === 'completed' && run.conclusion === 'failure') {
      tried = true
      try {
        gh(['run', 'rerun', String(run.databaseId), '--failed'])
        log('publish: GitHub’s deploy failed, so its failed job is running again')
        deadline = now() + WAIT
        outcome = ' after the deploy was re-run'
      } catch (error) {
        outcome = `, and the failed deploy couldn’t be re-run (${/** @type {Error} */ (error).message})`
      }
    }
    if (now() >= deadline) break
    await wait(EVERY)
  }
  throw new Error(
    `${done}, but the new build wasn’t seen live at https://${DOMAIN} in ${WAIT / 60_000} minutes${outcome}.\n` +
      `See ${run?.url ?? `https://github.com/${REPOSITORY}/actions`}, then re-run the deploy there or run npm run publish:web again.`,
  )
}

/** Process groups of the steps running now, to stop them on a signal. */
const running = /** @type {Set<number>} */ (new Set())

/**
 * @param {string} cwd
 * @param {NodeJS.ProcessEnv} env
 * @param {string[]} args  npm's
 * @returns {Promise<{ passed: boolean, output: string }>}
 */
function npm(cwd, env, ...args) {
  return new Promise((done) => {
    // A group of its own, so that stopping it stops what it started too.
    const child = spawn('npm', args, { cwd, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
    let output = ''
    child.stdout.on('data', (data) => (output += data))
    child.stderr.on('data', (data) => (output += data))
    if (child.pid) running.add(child.pid)
    /** @param {boolean} passed */
    const end = (passed) => {
      if (child.pid) running.delete(child.pid)
      done({ passed, output })
    }
    child.on('error', (error) => {
      output += error.message
      end(false)
    })
    child.on('close', (code) => end(code === 0))
  })
}

/**
 * Run `npm` steps at once in the checkout, and report each.
 * @param {string} cwd
 * @param {[name: string, args: string[], extra?: Record<string, string>][]} steps  `extra` is set
 *   for that step alone
 * @returns {Promise<void>}
 * @throws {Error} if any fails, after showing what it said
 */
async function steps(cwd, steps) {
  // What `npm run` sets would point the checkout's npm and build back at the working folder. Sentry's
  // token is a secret that no step needs.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^(npm_package_|npm_lifecycle_|npm_config_local_prefix$|INIT_CWD$|NODE_ENV$|VITE_|ZENITHQUEUE_|SENTRY_)/.test(name)),
  )
  const done = await Promise.all(
    steps.map(async ([name, args, extra]) => {
      const outcome = await npm(cwd, { ...env, ...extra }, ...args)
      console.log(`publish: ${name} ${outcome.passed ? 'passed' : 'failed'}`)
      return { name, ...outcome }
    }),
  )
  const failed = done.filter((step) => !step.passed)
  for (const { name, output } of failed) console.error(`\n--- ${name} failed ---\n${output.trim()}`)
  if (failed.length) throw new Error(`${failed.map(({ name }) => name).join(' and ')} failed`)
}

/**
 * @param {string} cwd
 * @param {string[]} args  gh's, never through a shell
 * @returns {string} what it printed
 * @throws {Error} with the first line of what it said, since the rest can name the account
 */
function gh(cwd, args) {
  const env = { ...process.env, GH_REPO: REPOSITORY, GH_PROMPT_DISABLED: '1' }
  try {
    // A limit, so that a hung call can't outlast the wait for the site.
    return execFileSync('gh', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 }).trim()
  } catch (error) {
    const { code, stderr, message } = /** @type {Error & { code?: string, stderr?: string }} */ (error)
    if (code === 'ENOENT') throw new Error('gh, GitHub’s command line tool, isn’t installed')
    throw new Error(stderr?.trim().split('\n')[0] || message)
  }
}

/**
 * What the release for a commit will be, from GitHub's own tags and releases. Local tags aren't
 * read or written: they can be missing or stale.
 * @param {string} root  the working folder
 * @param {string} source  the commit to publish
 * @returns {import('./release.mjs').Plan & { notes: string }} `notes` is empty for a commit that
 *   has its release
 * @throws {Error} if `gh` can't make a release, or the last one isn't part of `source`
 */
function prepareRelease(root, source) {
  /** @param {string[]} args */
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['inherit', 'pipe', 'pipe'] }).trim()
  if (gh(root, ['api', 'repos/{owner}/{repo}', '--jq', '.permissions.push']) !== 'true') {
    throw new Error(`gh is signed in, but can’t write to ${REPOSITORY}, so it couldn’t make the release`)
  }
  const list = gh(root, ['release', 'list', '--exclude-drafts', '--limit', '1000', '--json', 'tagName'])
  const released = /** @type {{ tagName: string }[]} */ (JSON.parse(list)).map(({ tagName }) => tagName)
  // An annotated tag is listed twice, and the line ending ^{} names its commit.
  const commits = new Map(
    git('ls-remote', '--tags', 'origin')
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const [commit = '', ref = ''] = line.split('\t')
        return [ref.replace(/^refs\/tags\/|\^\{\}$/g, ''), commit]
      }),
  )
  const tags = Array.from(commits, ([name, commit]) => ({ name, commit }))
  const { version: packageVersion } = JSON.parse(git('show', `${source}:package.json`))
  const plan = planRelease({ packageVersion, source, tags, released })
  if (plan.released) return { ...plan, notes: '' }

  const { previous } = plan
  if (previous) {
    try {
      git('merge-base', '--is-ancestor', previous.commit, source)
    } catch {
      throw new Error(
        `The last release, ${previous.name}, isn’t part of the commit to publish, so what changed since can’t be listed. ` +
          'Publish a main that holds it, or remove that release and its tag.',
      )
    }
  }
  const subjects =
    previous &&
    git('log', '--first-parent', '--no-show-signature', '--format=%s', `${previous.commit}..${source}`)
      .split('\n')
      .filter(Boolean)
  const context = { commit: source, url: `https://${DOMAIN}`, readme: `https://github.com/${REPOSITORY}#readme` }
  return { ...plan, notes: releaseNotes(subjects, context) }
}

/**
 * Make the release for a commit that is on gh-pages. `gh` creates the tag, so none is pushed from here.
 * @param {string} root  the working folder
 * @param {string} source
 * @param {string} tag
 * @param {string} notes
 * @param {string} temporary  a folder for the notes' file
 * @returns {string} the release's address
 * @throws {Error} saying that the app was pushed, and how to make the release
 */
function createRelease(root, source, tag, notes, temporary) {
  const file = join(temporary, 'notes.md')
  writeFileSync(file, notes)
  try {
    return gh(root, ['release', 'create', tag, '--target', source, '--title', tag, '--notes-file', file])
  } catch (error) {
    throw new Error(
      `The app was pushed to gh-pages, but the release ${tag} isn’t made: ${/** @type {Error} */ (error).message}\n` +
        'The site wasn’t checked. Run npm run publish:web again to create it.',
    )
  }
}

/**
 * Send a build's source maps to Sentry. A failure doesn't stop the publish: errors are still
 * reported, and publishing the same commit again sends the maps again.
 * @param {string} dist
 * @param {string} name  the release's, in Sentry
 * @param {import('./sentry.mjs').Upload} upload
 * @param {boolean} dryRun  send nothing
 * @returns {Promise<void>}
 */
async function sendMaps(dist, name, upload, dryRun) {
  if (dryRun) return console.log(`publish: dry run, no source maps sent to Sentry for ${name}`)
  try {
    console.log(`publish: sent the source maps of ${await uploadMaps(dist, name, upload)} scripts to Sentry for ${name}`)
  } catch (error) {
    console.error(
      `publish: the source maps didn’t reach Sentry, so the traces of errors in this version won’t be readable: ` +
        `${/** @type {Error} */ (error).message}. Publish again to send them.`,
    )
  }
}

/**
 * @param {string} root  the working folder
 * @param {boolean} dryRun  do everything but sending the source maps, the push and the release
 * @returns {Promise<void>}
 */
async function publish(root, dryRun) {
  /** @param {string} cwd @param {string[]} args */
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'] }).trim()

  // Everything quick that could stop it comes first.
  git(root, 'fetch', '--quiet', 'origin', 'main')
  const source = git(root, 'rev-parse', 'FETCH_HEAD')
  const pack = join(root, PACK)
  // Read from the commit, since the working folder's may be newer or older than what gets built.
  checkPack(pack, git(root, 'ls-tree', '--name-only', source, '--', SIGNALS) ? git(root, 'show', `${source}:${SIGNALS}`) : null)
  const email = git(root, 'config', '--default', '', '--get', 'user.email')
  checkEmail(email)
  const author = { name: git(root, 'config', '--default', 'ZenithQueue', '--get', 'user.name'), email }
  const remote = git(root, 'remote', 'get-url', '--push', 'origin')
  // In a linked worktree, private/ is in the main one.
  const common = resolve(root, git(root, 'rev-parse', '--git-common-dir'))
  const folders = new Set([resolve(root), basename(common) === '.git' ? dirname(common) : resolve(root)])
  const secrets = readSecrets([...folders])
  if (!secrets.places.length) console.log('publish: no private site on this machine, so no search for its coordinates')
  if (!secrets.trees.length) console.log('publish: no private tree line on this machine, so no search for its points')

  const sentry = readSentrySettings([...folders], process.env)
  if (!sentry.dsn) console.log('publish: no ZENITHQUEUE_SENTRY_DSN, so this build reports no errors')
  else if (!sentry.upload) console.log('publish: no SENTRY_AUTH_TOKEN, so the traces of reported errors won’t be readable')
  const measurementId = readMeasurementId([...folders], process.env)
  if (!measurementId) console.log('publish: no ZENITHQUEUE_GA_MEASUREMENT_ID, so this build counts no visits')

  const release = prepareRelease(root, source)
  const tag = `v${release.version}`
  const address = `https://github.com/${REPOSITORY}/releases/tag/${tag}`

  console.log(`publish: building origin/main as ${tag}, ${git(root, 'log', '-1', '--format=%h %s', source)}`)

  const temporary = mkdtempSync(join(tmpdir(), 'zenithqueue-publish-'))
  const clean = () => rmSync(temporary, { recursive: true, force: true, maxRetries: 5 })
  /** @param {NodeJS.Signals} signal */
  const stop = (signal) => {
    for (const group of running) {
      try {
        process.kill(-group, 'SIGKILL')
      } catch {
        // Already gone.
      }
    }
    clean()
    console.error(`\npublish: stopped by ${signal}`)
    process.exit(1)
  }
  const signals = /** @type {const} */ (['SIGINT', 'SIGTERM', 'SIGHUP'])
  for (const signal of signals) process.on(signal, stop)

  try {
    // A clone, not a worktree: `npm ci` turns hooks on, and this way only in the copy's own config.
    const checkout = join(temporary, 'checkout')
    git(root, 'clone', '--quiet', '--no-checkout', resolve(root), checkout)
    git(checkout, 'checkout', '--quiet', '--detach', source)
    await steps(checkout, [['npm ci', ['ci', '--include=dev']]])
    cpSync(pack, join(checkout, PACK), { recursive: true })
    await steps(checkout, [
      ['types', ['run', 'typecheck']],
      ['unit tests', ['run', 'test:unit']],
      [
        'build',
        ['run', 'build'],
        {
          ZENITHQUEUE_VERSION: release.version,
          ...(sentry.dsn && { VITE_SENTRY_DSN: sentry.dsn }),
          ...(sentry.upload && { ZENITHQUEUE_SOURCE_MAPS: '1' }),
          ...(measurementId && { VITE_GA_MEASUREMENT_ID: measurementId }),
        },
      ],
    ])
    const dist = join(checkout, 'dist')
    for (const name of ['index.html', 'sw.js', 'previews/pack.json']) {
      if (!existsSync(join(dist, name))) throw new Error(`The build has no ${name}`)
    }
    // With the source maps, since those leave this machine too.
    const files = builtFiles(dist)
    const hits = searchBuild(files, secrets)
    if (hits.length) {
      throw new Error(`The build holds personal data:\n${hits.map(({ file, kind }) => `  ${file}: ${kind}`).join('\n')}`)
    }
    const token = sentry.upload?.token
    if (token && files.some(({ content }) => content?.includes(token))) throw new Error('The build holds the Sentry token')
    console.log(`publish: searched ${files.length} files, no personal data found`)
    if (sentry.upload) await sendMaps(dist, releaseName(release.version, buildCommit(checkout)), sentry.upload, dryRun)
    removeMaps(dist)
    const script = scriptOf(readFileSync(join(dist, 'index.html'), 'utf8'))
    if (!script) throw new Error('The build’s index.html loads no script, so the site couldn’t be checked for it')
    addPagesFiles(dist)
    // The same commit built again has the same name, which the site may be serving already.
    const before = dryRun ? null : await servedScript()
    // Waits a turn, so that a signal that came during the search stops it here.
    await new Promise((done) => setTimeout(done, 50))
    const commit = commitAndPush({ dist, remote, author, source, push: !dryRun })
    if (dryRun) {
      console.log(`publish: dry run, nothing pushed. ${source} is ready for https://${DOMAIN}`)
      console.log(
        release.released
          ? `publish: ${tag} already has a release for this commit, so there would be no new one`
          : `publish: the release ${tag} would say:\n\n${release.notes}`,
      )
    } else {
      console.log(`publish: pushed ${source} to gh-pages, as ${commit}`)
      console.log(
        release.released
          ? `publish: ${tag} already has a release for this commit, so no new one: ${address}`
          : `publish: released ${tag}: ${createRelease(root, source, tag, release.notes, temporary)}`,
      )
      console.log(`publish: waiting for https://${DOMAIN} to serve it, which can take a few minutes`)
      await waitUntilLive({
        commit,
        script,
        trustSite: before !== null && before !== script,
        done: `The push to gh-pages and the release ${tag} did happen`,
        gh: (args) => gh(root, args),
      })
      console.log(`publish: https://${DOMAIN} is live with ${source}`)
    }
  } finally {
    clean()
    for (const signal of signals) process.off(signal, stop)
  }
}

/** @returns {Promise<void>} */
async function main() {
  const args = process.argv.slice(2)
  // A mistyped --dry-run must not publish.
  const unknown = args.filter((arg) => arg !== '--dry-run')
  if (unknown.length) throw new Error(`Unknown option ${unknown.join(' ')}. The only one is --dry-run.`)
  // Run from a git hook or alias, git's variables would point at the wrong repository.
  const local = execFileSync('git', ['rev-parse', '--local-env-vars'], { encoding: 'utf8' })
  for (const name of local.split('\n')) delete process.env[name]
  await publish(fileURLToPath(new URL('../', import.meta.url)), args.includes('--dry-run'))
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    await main()
  } catch (error) {
    console.error(`publish: ${/** @type {Error & { stderr?: string }} */ (error).stderr?.trim() || /** @type {Error} */ (error).message}`)
    process.exitCode = 1
  }
}
