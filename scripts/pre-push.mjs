/**
 * What `git push` runs before it sends anything: the type check, the unit tests, a build and the
 * decisions check, all at once. Any failure stops the push. There are no checks on GitHub.
 * scripts/hooks/pre-push hands over to this.
 */
import { execFile, execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

const run = promisify(execFile)
const ROOT = fileURLToPath(new URL('../', import.meta.url))
/** git writes this for the commit of a ref that is being deleted. */
const NONE = /^0+$/
/** Fails without gh, a sign-in, or access to the roadmap project. */
const PROJECT_QUERY = '{ user(login: "johnwebbcole") { projectV2(number: 1) { id } } }'

/** @typedef {{ localRef: string, localSha: string, remoteRef: string, remoteSha: string }} Ref */
/** @typedef {{ action: 'check' } | { action: 'skip' | 'stop', reason: string }} Decision */
/** @typedef {{ result: 'passed' | 'failed' | 'skipped', output: string }} Outcome */

/**
 * The refs git says it is about to push, one to a line.
 * @param {string} input  the hook's standard input
 * @returns {Ref[]}
 */
export function readPush(input) {
  return input
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => {
      const [localRef = '', localSha = '', remoteRef = '', remoteSha = ''] = line.trim().split(' ')
      return { localRef, localSha, remoteRef, remoteSha }
    })
}

/**
 * Whether to run the checks. They read the files on disk, so those must be what is being pushed.
 * @param {Ref[]} refs  with each `localSha` naming a commit, not a tag object
 * @param {{ head: string, changed: string[] }} checkout  HEAD's commit, and tracked files that differ from it
 * @returns {Decision}
 */
export function decide(refs, { head, changed }) {
  const sent = refs.filter((ref) => !NONE.test(ref.localSha))
  if (!sent.length) return { action: 'skip', reason: 'no commits are being pushed' }
  const other = sent.find((ref) => ref.localSha !== head)
  if (other)
    return {
      action: 'stop',
      reason: `${other.localRef} is not what is checked out, so the checks can't test it. Switch to it, then push.`,
    }
  if (changed.length)
    return {
      action: 'stop',
      reason: `These files have uncommitted changes, so the checks would not test what is pushed: ${changed.join(', ')}. Commit or stash them.`,
    }
  return { action: 'check' }
}

/**
 * @param {string} command
 * @param {string[]} args
 * @returns {Promise<Outcome>}
 */
async function attempt(command, args) {
  try {
    const { stdout, stderr } = await run(command, args, { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 })
    return { result: 'passed', output: stdout + stderr }
  } catch (error) {
    const { stdout = '', stderr = '', message } = /** @type {Error & { stdout?: string, stderr?: string }} */ (error)
    return { result: 'failed', output: stdout + stderr || message }
  }
}

/** @returns {Promise<Outcome>} */
async function checkDecisions() {
  const access = await attempt('gh', ['api', 'graphql', '-f', `query=${PROJECT_QUERY}`])
  if (access.result === 'failed')
    return { result: 'skipped', output: `It needs gh signed in with access to the roadmap project.\n${access.output}` }
  return attempt(process.execPath, ['scripts/roadmap.mjs', 'check', '--base=origin/main'])
}

/**
 * Run every check and report each as it ends, then what the failed ones said.
 * @returns {Promise<boolean>} whether the push can go ahead
 */
async function runChecks() {
  // A build of its own, so dist/ isn't replaced.
  const out = mkdtempSync(join(tmpdir(), 'zenithqueue-push-'))
  const clean = () => rmSync(out, { recursive: true, force: true })
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'])
    process.once(signal, () => {
      clean()
      process.exit(1)
    })

  /** @type {[name: string, start: () => Promise<Outcome>][]} */
  const checks = [
    ['types', () => attempt('npm', ['run', 'typecheck'])],
    ['unit tests', () => attempt('npm', ['run', 'test:unit'])],
    ['build', () => attempt('npm', ['run', 'build', '--', `--outDir=${out}`, '--emptyOutDir'])],
    ['decisions', checkDecisions],
  ]
  console.log(`pre-push: running ${checks.map(([name]) => name).join(', ')}`)
  try {
    const done = await Promise.all(
      checks.map(async ([name, start]) => {
        const outcome = await start()
        console.log(`pre-push: ${name} ${outcome.result}`)
        return { name, ...outcome }
      }),
    )
    for (const { name, result, output } of done) {
      // A check that passes can still warn, and a skipped one says why.
      const shown = result === 'passed' ? output.match(/^warning: .*$/gm)?.join('\n') : output
      if (shown) console.log(`\n--- ${name} ${result} ---\n${shown.trim()}`)
    }
    return done.every(({ result }) => result !== 'failed')
  } finally {
    clean()
  }
}

/** @returns {Promise<void>} */
async function main() {
  // git can point these at the repository for a hook. The checks, and the specs' own git, find it.
  const local = execFileSync('git', ['rev-parse', '--local-env-vars'], { encoding: 'utf8' })
  for (const name of local.split('\n')) delete process.env[name]

  /** @param {string[]} args */
  const git = (args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim()
  // An annotated tag is pushed as its own object, so compare the commit it holds.
  const refs = readPush(readFileSync(0, 'utf8')).map((ref) =>
    NONE.test(ref.localSha) ? ref : { ...ref, localSha: git(['rev-parse', `${ref.localSha}^{commit}`]) },
  )
  const changed = git(['diff', '--name-only', 'HEAD']).split('\n').filter(Boolean)
  const decision = decide(refs, { head: git(['rev-parse', 'HEAD']), changed })

  if (decision.action === 'skip') return console.log(`pre-push: checks skipped, ${decision.reason}`)
  if (decision.action === 'stop') {
    console.error(`pre-push: ${decision.reason}`)
    process.exitCode = 1
  } else if (!(await runChecks())) {
    console.error('\npre-push: a check failed, so nothing was pushed')
    process.exitCode = 1
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
