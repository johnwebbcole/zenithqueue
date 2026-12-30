/**
 * Make dist/sw.js at build time: src/sw/worker.js with the list of built files above it. The dev
 * server has no service worker, so it never hides a change.
 */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

/** @typedef {{ name: string, content: string | Uint8Array }} BuiltFile  `name` is relative to dist/ */

/** Personal data: the private folder, horizon files, exported settings and recordings of a trace. */
export const PERSONAL = /(^|\/)private\/|\.hzn$|\.zenithqueue\.json$|(^|\/)zenithqueue-trace-[^/]*$/i

/**
 * @param {BuiltFile[]} files everything the build puts in dist/
 * @param {string} source the worker's code
 * @returns {string} the whole of sw.js
 * @throws {Error} if personal data is about to ship
 */
export function buildWorker(files, source) {
  const personal = files.find(({ name }) => PERSONAL.test(name))
  if (personal) throw new Error(`Personal data must never ship, but the build holds ${personal.name}`)
  const kept = files
    .filter(({ name }) => !name.endsWith('.map') && !/(^|\/)\./.test(name))
    .sort((a, b) => (a.name < b.name ? -1 : 1))
  // Any change to a file or to the worker makes a new version, which is how an update is noticed.
  const hash = createHash('sha256').update(source)
  for (const { name, content } of kept) {
    hash.update(`\0${name}\0${createHash('sha256').update(content).digest('hex')}`)
  }
  const build = {
    version: hash.digest('hex').slice(0, 12),
    // The page is saved as its folder, because some hosts redirect index.html to it.
    files: kept.map(({ name }) => (name === 'index.html' ? './' : name)),
  }
  return `self.BUILD = ${JSON.stringify(build)}\n${source}`
}

/**
 * @param {string} folder
 * @returns {BuiltFile[]} every file in it, none if there is no folder
 */
function filesIn(folder) {
  if (!folder) return []
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const path = join(entry.parentPath, entry.name)
      return { name: relative(folder, path).split(sep).join('/'), content: readFileSync(path) }
    })
}

/**
 * @returns {import('vite').Plugin}
 */
export function offlinePlugin() {
  let publicDir = ''
  return {
    name: 'zenithqueue-offline',
    apply: 'build',
    // After the plugin that adds index.html to the bundle.
    enforce: 'post',
    configResolved(config) {
      publicDir = config.publicDir
    },
    generateBundle(_, bundle) {
      const built = Object.values(bundle).map((output) => ({
        name: output.fileName,
        content: output.type === 'chunk' ? output.code : output.source,
      }))
      // Vite copies public/ into dist/ without putting it in the bundle.
      const files = [...built, ...filesIn(publicDir)]
      if (!files.some(({ name }) => name === 'index.html')) this.error('The build has no index.html to save')
      const source = readFileSync(fileURLToPath(new URL('../src/sw/worker.js', import.meta.url)), 'utf8')
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: buildWorker(files, source) })
    },
  }
}
