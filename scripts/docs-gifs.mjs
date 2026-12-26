/**
 * Turn the movies recorded by e2e/docs/*.docs.js into looping GIFs for the docs. Needs ffmpeg.
 *
 *   npm run docs:movies    record   -> .docs-movies/<name>.webm and <name>.json
 *   npm run docs:gifs      convert  -> docs/media/<name>.gif and manifest.json
 *   npm run docs:media     both
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { hashFile } from './docs-media.mjs'

/** @typedef {{ status: number | null, stdout: string, stderr: string }} RunResult */
/** @typedef {(command: string, args: string[]) => RunResult} Runner */

/** Limits for one GIF. Every version of every GIF stays in git, so keep them small. */
export const BUDGET = { seconds: 20, bytes: 1.5 * 1024 * 1024 }

const FPS = 12
/** How long the last frame stays before the GIF starts again. */
const HOLD_SECONDS = 2

/**
 * One palette for the whole movie, then the frames drawn with it.
 * @param {string} input
 * @param {string} output
 * @returns {string[]}
 */
export function ffmpegArgs(input, output) {
  const filter =
    `fps=${FPS},tpad=stop_mode=clone:stop_duration=${HOLD_SECONDS},split[a][b];` +
    '[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=none'
  return ['-y', '-v', 'error', '-i', input, '-vf', filter, '-loop', '0', output]
}

/**
 * @param {{ bytes: number, seconds: number }} gif
 * @returns {string[]} one message for each limit it breaks
 */
export function overBudget({ bytes, seconds }) {
  const mb = (/** @type {number} */ n) => (n / 1024 / 1024).toFixed(2)
  const problems = []
  if (!(bytes <= BUDGET.bytes)) problems.push(`${mb(bytes)} MB is over ${mb(BUDGET.bytes)} MB: show less movement or a smaller page`)
  if (!(seconds <= BUDGET.seconds)) problems.push(`${seconds.toFixed(1)} s is over ${BUDGET.seconds} s: cut a step or a caption`)
  return problems
}

/** @type {Runner} */
const spawn = (command, args) => {
  const { status, stdout, stderr } = spawnSync(command, args, { encoding: 'utf8' })
  return { status, stdout: stdout ?? '', stderr: stderr ?? '' }
}

/**
 * Convert every finished recording. A GIF that fails or is over budget leaves the old one in place.
 * @param {string} root the project folder
 * @param {Runner} [run]
 * @returns {{ name: string, problems: string[] }[]}
 */
export function convertMovies(root, run = spawn) {
  const movies = join(root, '.docs-movies')
  const media = join(root, 'docs/media')
  const names = existsSync(movies)
    ? readdirSync(movies).filter((file) => file.endsWith('.json')).map((file) => file.slice(0, -'.json'.length))
    : []
  if (!names.length) throw new Error('Nothing is recorded. Run npm run docs:movies first.')
  if (run('ffmpeg', ['-version']).status !== 0) throw new Error('ffmpeg is missing. On a Mac: brew install ffmpeg')

  mkdirSync(media, { recursive: true })
  const manifestFile = join(media, 'manifest.json')
  /** @type {import('./docs-media.mjs').Manifest} */
  const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : {}

  const results = names.map((name) => {
    /** @type {{ spec: string }} */
    const { spec } = JSON.parse(readFileSync(join(movies, `${name}.json`), 'utf8'))
    const draft = join(movies, `${name}.gif`)
    const made = run('ffmpeg', ffmpegArgs(join(movies, `${name}.webm`), draft))
    if (made.status !== 0) return { name, problems: [`ffmpeg failed: ${made.stderr.trim()}`] }

    const bytes = statSync(draft).size
    const probe = run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', draft])
    const seconds = Number.parseFloat(probe.stdout)
    const problems = overBudget({ bytes, seconds })
    if (problems.length) {
      rmSync(draft)
      return { name, problems }
    }
    renameSync(draft, join(media, `${name}.gif`))
    manifest[`${name}.gif`] = { spec, specHash: hashFile(join(root, spec)), bytes, seconds }
    return { name, problems }
  })

  // Forget GIFs that have been deleted.
  const kept = Object.entries(manifest).filter(([file]) => existsSync(join(media, file)))
  writeFileSync(manifestFile, `${JSON.stringify(Object.fromEntries(kept.sort()), null, 2)}\n`)
  return results
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const results = convertMovies(process.cwd())
    for (const { name, problems } of results) console.log(`${name}: ${problems.join('; ') || 'ok'}`)
    if (results.some(({ problems }) => problems.length)) process.exitCode = 1
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
