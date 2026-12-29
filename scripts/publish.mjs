/**
 * `npm run publish:web`: put the app at https://zenithqueue.jwc.dev. It builds origin/main in a
 * temporary checkout, never the working folder, adds this machine's preview pack, searches the
 * result for personal data, and force-pushes it to gh-pages as one commit with no history.
 * `--dry-run` does everything but the push.
 */
import { execFileSync, spawn } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { PERSONAL } from './offline-plugin.mjs'
import { SIGNALS, differingSignals } from './signals.mjs'

const DOMAIN = 'zenithqueue.jwc.dev'
/** The only ref this script ever pushes to. */
const TARGET = 'refs/heads/gh-pages'
const PACK = 'tools/previews/pack'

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
 * @param {[name: string, args: string[]][]} steps
 * @returns {Promise<void>}
 * @throws {Error} if any fails, after showing what it said
 */
async function steps(cwd, steps) {
  // What `npm run` sets would point the checkout's npm and build back at the working folder.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^(npm_package_|npm_lifecycle_|npm_config_local_prefix$|INIT_CWD$|NODE_ENV$|VITE_)/.test(name)),
  )
  const done = await Promise.all(
    steps.map(async ([name, args]) => {
      const outcome = await npm(cwd, env, ...args)
      console.log(`publish: ${name} ${outcome.passed ? 'passed' : 'failed'}`)
      return { name, ...outcome }
    }),
  )
  const failed = done.filter((step) => !step.passed)
  for (const { name, output } of failed) console.error(`\n--- ${name} failed ---\n${output.trim()}`)
  if (failed.length) throw new Error(`${failed.map(({ name }) => name).join(' and ')} failed`)
}

/**
 * @param {string} root  the working folder
 * @param {boolean} dryRun  do everything but the push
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

  console.log(`publish: building origin/main, ${git(root, 'log', '-1', '--format=%h %s', source)}`)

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
      ['build', ['run', 'build']],
    ])
    const dist = join(checkout, 'dist')
    for (const name of ['index.html', 'sw.js', 'previews/pack.json']) {
      if (!existsSync(join(dist, name))) throw new Error(`The build has no ${name}`)
    }
    const files = builtFiles(dist)
    const hits = searchBuild(files, secrets)
    if (hits.length) {
      throw new Error(`The build holds personal data:\n${hits.map(({ file, kind }) => `  ${file}: ${kind}`).join('\n')}`)
    }
    console.log(`publish: searched ${files.length} files, no personal data found`)
    addPagesFiles(dist)
    // Waits a turn, so that a signal that came during the search stops it here.
    await new Promise((done) => setTimeout(done, 50))
    const commit = commitAndPush({ dist, remote, author, source, push: !dryRun })
    if (dryRun) {
      console.log(`publish: dry run, nothing pushed. ${source} is ready for https://${DOMAIN}`)
    } else {
      console.log(`publish: published ${source} to https://${DOMAIN}, as ${commit} on gh-pages`)
      console.log('publish: GitHub takes a minute or so to serve it')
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
