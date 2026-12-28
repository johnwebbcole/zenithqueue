/**
 * Total the hours in a folder of the camera's FITS files, and write them to one small file for the
 * app to import: `npm run progress -- <folder> [--out <file>]`. The folder is only read, and of
 * each file only the header, so the site's coordinates never leave it (D-40).
 */
import { open, readFile, readdir, realpath, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { filterName, frameFrom, hoursText, parseProgress, readHeader, totalHours } from '../src/core/progress.js'
import { FILTERS } from '../src/data/gear.js'
import { TARGETS } from '../src/data/targets.js'

const USAGE = 'Usage: npm run progress -- <folder of images> [--out <file>]'
/** Git ignores this name. */
const FILE_NAME = 'zenithqueue-progress.json'
const BLOCK = 2880
/** Far more than any header uses, so a damaged file isn't read to its end. */
const MAX_BLOCKS = 64
const NAMES_SHOWN = 5

/**
 * @param {string} path
 * @returns {Promise<{ header: import('../src/core/progress.js').Header | null, size: number }>}
 */
async function headerOf(path) {
  const file = await open(path, 'r')
  try {
    const { size } = await file.stat()
    let text = ''
    for (let block = 0; block < MAX_BLOCKS; block++) {
      const buffer = Buffer.alloc(BLOCK)
      const { bytesRead } = await file.read(buffer, 0, BLOCK, block * BLOCK)
      text += buffer.toString('latin1', 0, bytesRead)
      const header = readHeader(text)
      if (header || bytesRead < BLOCK) return { header, size }
    }
    return { header: null, size }
  } finally {
    await file.close()
  }
}

/**
 * @param {string} folder
 * @returns {Promise<{
 *   frames: import('../src/core/progress.js').Frame[],
 *   skipped: Map<string, string[]>,
 *   others: number,
 * }>} the light frames, the paths left out under why, and how many files aren't FITS
 */
export async function readFolder(folder) {
  /** @type {import('../src/core/progress.js').Frame[]} */
  const frames = []
  /** @type {Map<string, string[]>} */
  const skipped = new Map()
  let others = 0
  const skip = (/** @type {string} */ reason, /** @type {string} */ path) =>
    skipped.set(reason, [...(skipped.get(reason) ?? []), path])

  /** @param {string} at */
  async function walk(at) {
    const entries = await readdir(at, { withFileTypes: true })
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      // Hidden files include the copies macOS leaves on network shares.
      if (entry.name.startsWith('.')) continue
      const full = join(at, entry.name)
      const path = relative(folder, full).split(sep).join('/')
      try {
        if (entry.isDirectory()) await walk(full)
        // A link could lead out of the folder, or round in a circle.
        else if (entry.isSymbolicLink()) skip('a link, not followed', path)
        else if (!/\.(fit|fits|fts)$/i.test(entry.name)) others++
        else {
          const { header, size } = await headerOf(full)
          if (!header) skip('not a readable FITS header', path)
          else {
            const { frame, skip: reason } = frameFrom(header, path, size)
            if (frame) frames.push(frame)
            else skip(reason, path)
          }
        }
      } catch {
        skip('couldn’t be read', path)
      }
    }
  }

  await walk(folder)
  return { frames, skipped, others }
}

/** @returns {string} a few names, and how many more */
const some = (/** @type {string[]} */ names) => {
  const more = names.length - NAMES_SHOWN
  return names.slice(0, NAMES_SHOWN).join(', ') + (more > 0 ? `, and ${more} more` : '')
}

const count = (/** @type {number} */ n, /** @type {string} */ word) => `${n} ${word}${n === 1 ? '' : 's'}`

/**
 * @param {ReturnType<typeof totalHours>} totals
 * @param {Awaited<ReturnType<typeof readFolder>>} read
 * @returns {string[]} what to print
 */
export function report({ progress, unmatched, strangeFilters, noObject, repeats }, { skipped, others }) {
  const lines = ['Hours by target and filter:']
  for (const [id, byFilter] of Object.entries(progress.targets)) {
    const total = Object.values(byFilter).reduce((sum, hours) => sum + hours, 0)
    lines.push(`  ${TARGETS.find((target) => target.id === id)?.names[0] ?? id}: ${hoursText(total)} h`)
    for (const [key, hours] of Object.entries(byFilter)) lines.push(`    ${filterName(key, FILTERS)}: ${hoursText(hours)} h`)
  }
  if (!Object.keys(progress.targets).length) lines.push('  None.')

  if (unmatched.length) {
    lines.push('', 'Names that match no target, so their hours aren’t counted:')
    for (const { name, frames, hours } of unmatched) {
      lines.push(`  “${name}”: ${count(frames, 'frame')}, ${hoursText(hours)} h`)
    }
  }
  if (strangeFilters.length) {
    lines.push('', `Names that aren’t example filters, listed as written: ${some(strangeFilters)}`)
    lines.push('The app shows them under your filter of that name, if you have one.')
  }

  const left = [...skipped, ['no object name', noObject], ['a repeat of a frame already counted', repeats]]
  const listed = /** @type {[string, string[]][]} */ (left).filter(([, paths]) => paths.length)
  if (listed.length) {
    lines.push('', 'Files skipped:')
    for (const [reason, paths] of listed) lines.push(`  ${count(paths.length, 'file')}, ${reason}: ${some(paths)}`)
  }
  if (others) lines.push('', `Ignored ${others === 1 ? '1 file that isn’t a FITS image' : `${others} files that aren’t FITS images`}.`)
  return lines
}

/**
 * Write nothing over a file that isn't an earlier result, and nothing inside the image folder.
 * @param {string} out
 * @param {string} folder
 * @returns {Promise<void>}
 * @throws {Error} saying why the file can't be written there
 */
async function checkOut(out, folder) {
  const real = join(await realpath(dirname(out)), basename(out))
  const from = relative(await realpath(folder), real)
  if (from !== '..' && !from.startsWith(`..${sep}`) && !isAbsolute(from)) {
    throw new Error('The output file can’t be inside the image folder. Give another with --out.')
  }
  const before = await readFile(out, 'utf8').catch((/** @type {NodeJS.ErrnoException} */ cause) => {
    if (cause.code === 'ENOENT') return null
    throw cause
  })
  if (before !== null && parseProgress(before).error !== null) {
    throw new Error(`${out} already exists and isn’t an hours file, so it was left alone.`)
  }
}

/**
 * @param {string[]} args
 * @param {{ cwd: string, log: (line: string) => void, now?: Date, timeZone?: string }} options
 * @returns {Promise<number>} the exit code
 */
export async function run(args, { cwd, log, now = new Date(), timeZone }) {
  const rest = [...args]
  const at = rest.indexOf('--out')
  const given = at < 0 ? FILE_NAME : rest.splice(at, 2)[1]
  const [folderGiven, ...extra] = rest
  if (!folderGiven || !given || extra.length) {
    log(USAGE)
    return 1
  }
  const folder = resolve(cwd, folderGiven)
  const out = resolve(cwd, given)
  if (!(await stat(folder).then((info) => info.isDirectory(), () => false))) {
    log(`No folder at ${folder}. Nothing was written.`)
    return 1
  }

  try {
    await checkOut(out, folder)
    const read = await readFolder(folder)
    const totals = totalHours(read.frames, {
      targets: TARGETS,
      filters: FILTERS,
      made: now,
      timeZone: timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
    })
    for (const line of report(totals, read)) log(line)
    // Importing replaces the hours before, so a wrong folder mustn't make an empty file.
    if (!read.frames.length) {
      log('')
      log('No light frames found. Nothing was written.')
      return 1
    }
    await writeFile(out, JSON.stringify(totals.progress))
    log('')
    log(`Wrote ${out}. In the app, choose Import hours on Horizon and gear.`)
    if (read.skipped.has('couldn’t be read')) log('Some files couldn’t be read, so the hours may be short.')
    return 0
  } catch (cause) {
    log(`${cause instanceof Error ? cause.message : cause} Nothing was written.`)
    return 1
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // npm runs from the project's folder, so a relative path is taken from where it was typed.
  const cwd = process.env.INIT_CWD ?? process.cwd()
  process.exitCode = await run(process.argv.slice(2), { cwd, log: (line) => console.log(line) })
}
