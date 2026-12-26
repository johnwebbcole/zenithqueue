/**
 * Serve the preview pack made on this machine at previews/, beside the app: from tools/previews/pack
 * in development, and copied into dist/ by a build. The pack isn't in git, so without one there is
 * simply nothing there. A build's service worker doesn't list these files: the app saves them
 * itself, when asked.
 */
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const TYPES = { json: 'application/json', webp: 'image/webp' }

/** @returns {{ images: Record<string, object> } | null} what pack.json holds, or null without a pack */
function readPackFile(/** @type {string} */ folder) {
  try {
    return JSON.parse(readFileSync(join(folder, 'pack.json'), 'utf8'))
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code === 'ENOENT') return null
    throw error
  }
}

/** pack.json with each image's size added, so the app can say how much it will download. */
function sizedPack(/** @type {string} */ folder, /** @type {{ images: Record<string, object> }} */ pack) {
  const images = Object.fromEntries(
    Object.entries(pack.images).map(([name, image]) => [
      name,
      { ...image, bytes: statSync(join(folder, name)).size },
    ]),
  )
  return JSON.stringify({ ...pack, images })
}

/**
 * @param {string} folder  the pack's
 * @param {string} name  the file asked for, such as pack.json or images/m1.webp
 * @returns {{ body: string | Buffer, type: string } | null} only pack.json and the images it lists
 */
export function packAsset(folder, name) {
  const pack = readPackFile(folder)
  if (!pack) return null
  if (name === 'pack.json') return { body: sizedPack(folder, pack), type: TYPES.json }
  if (!Object.hasOwn(pack.images, name)) return null
  try {
    return { body: readFileSync(join(folder, name)), type: TYPES.webp }
  } catch {
    return null
  }
}

/**
 * @param {string} folder  the pack's
 * @param {string} out  where a build serves it from
 * @returns {void}
 */
export function copyPack(folder, out) {
  const pack = readPackFile(folder)
  if (!pack) return
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, 'pack.json'), sizedPack(folder, pack))
  for (const name of Object.keys(pack.images)) {
    mkdirSync(dirname(join(out, name)), { recursive: true })
    copyFileSync(join(folder, name), join(out, name))
  }
}

/**
 * @param {string} [folder]  the pack's, from the project's root
 * @returns {import('vite').Plugin}
 */
export function previewPackPlugin(folder = 'tools/previews/pack') {
  let pack = ''
  let out = ''
  let base = '/'
  return {
    name: 'zenithqueue-preview-pack',
    configResolved(config) {
      pack = resolve(config.root, folder)
      out = resolve(config.root, config.build.outDir, 'previews')
      base = config.base
    },
    configureServer(server) {
      server.middlewares.use(`${base}previews/`, (request, response) => {
        const asset = packAsset(pack, decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname.slice(1)))
        if (!asset) return void response.writeHead(404).end()
        response.writeHead(200, { 'Content-Type': asset.type, 'Cache-Control': 'no-cache' }).end(asset.body)
      })
    },
    // The built files are served as they are. This only stops a missing one answering with the app.
    configurePreviewServer(server) {
      server.middlewares.use(`${base}previews/`, (request, response, next) => {
        const name = decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname.slice(1))
        try {
          if (statSync(join(out, name)).isFile()) return next()
        } catch {
          // Not there.
        }
        response.writeHead(404).end()
      })
    },
    closeBundle() {
      if (this.environment.mode === 'build') copyPack(pack, out)
    },
  }
}
