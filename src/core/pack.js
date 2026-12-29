/**
 * Reading the preview pack that tools/previews makes. Its README describes pack.json.
 */

import { FILTERS, RIGS } from '../data/gear.js'
import { frameArcmin } from './gear.js'

/** @typedef {import('./target.js').Target} Target */
/** @typedef {import('./gear.js').Rig} Rig */
/** @typedef {import('./gear.js').Filter} Filter */
/** @typedef {import('./gear.js').Band} Band */
/**
 * @typedef {object} PackImage
 * @property {'narrowband' | 'broadband'} kind
 * @property {string} source  a key of the pack's `sources`
 * @property {string} credit
 * @property {string} license
 * @property {number} width
 * @property {number} height
 * @property {[number, number]} [covers]  the sky it spans, width and height in arcminutes. Without
 *   it, the image is the scope's frame.
 * @property {string} [gap]  why part of the picture is empty
 * @property {number} [bytes]  added by whatever serves the pack
 */
/**
 * @typedef {object} PackTarget
 * @property {Record<string, string>} previews  "rig:filter" -> image name
 * @property {Target['signal']} [signal]
 * @property {string} [fallback]  why every filter shows a broadband image
 */
/**
 * @typedef {object} Pack
 * @property {1} version
 * @property {Record<string, { name: string, url?: string, licenseUrl?: string }>} sources
 * @property {Record<string, PackImage>} images
 * @property {Record<string, PackTarget>} targets
 */
/** @typedef {[name: string, bytes: number | undefined]} PackFile */
/** @typedef {{ name: string, credit: string, license: string, url?: string, licenseUrl?: string }} Credit */
/** How the server has answered for its pack. @typedef {'asking' | 'answered' | 'unreachable'} ServerState */

/** An image lies directly in the pack's images folder, so a pack can't name anything else. */
const IMAGE_NAME = /^images\/[\w+-][\w.+-]*$/

const isObject = (/** @type {unknown} */ value) =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Only web addresses become links. */
const webAddress = (/** @type {string | undefined} */ url) => (url && /^https?:\/\//.test(url) ? url : undefined)

/**
 * @param {unknown} value  what was read from pack.json
 * @returns {Pack | null} null when it isn't a pack this version can read
 */
export function toPack(value) {
  const pack = /** @type {Pack} */ (value)
  if (!isObject(pack) || pack.version !== 1 || !isObject(pack.images) || !isObject(pack.targets)) return null
  if (!Object.keys(pack.images).every((name) => IMAGE_NAME.test(name))) return null
  return { ...pack, sources: isObject(pack.sources) ? pack.sources : {} }
}

/** @typedef {{ file: string, image: PackImage, fallback?: string, borrowed?: boolean }} Preview */

/**
 * @param {Pack | null} pack
 * @param {string} targetId
 * @param {string} rigId
 * @param {string} filterId
 * @param {ReadonlyMap<string, number>} [sizes]  the size of each image saved
 * @returns {Preview | null} null when the pack has no
 *   picture of that target through that scope and filter
 */
export function previewFor(pack, targetId, rigId, filterId, sizes) {
  const target = pack?.targets[targetId]
  const file = target?.previews[`${rigId}:${filterId}`]
  const listed = file === undefined ? undefined : pack?.images[file]
  if (!file || !listed) return null
  const image = believed(listed, sizes?.get(file))
  return target?.fallback ? { file, image, fallback: target.fallback } : { file, image }
}

/**
 * @param {Pack | null} saved  this device's pack
 * @param {Pack | null} offered  the server's
 * @returns {Pack | null} the one that says which picture to show, and whom to credit
 */
export function shownPack(saved, offered) {
  return saved ?? offered
}

/**
 * Where to get a picture. One on this device is never fetched (D-9).
 * @param {Preview | null} preview
 * @param {boolean} saved  whether it is on this device
 * @param {string} base  where the app is served from, ending in a slash
 * @returns {{ file: string } | { url: string } | null} `file` to read from this device, `url` to
 *   fetch, and null when there is no picture
 */
export function pictureFrom(preview, saved, base) {
  if (!preview) return null
  return saved ? { file: preview.file } : { url: `${base}previews/${preview.file}` }
}

/**
 * What an empty frame says when there is no picture to get.
 * @param {Pack | null} pack  the one shown
 * @param {ServerState} server
 * @returns {string} nothing while the server is still being asked
 */
export function emptyText(pack, server) {
  if (pack || server === 'answered') return 'No preview'
  return server === 'asking' ? '' : 'No connection, and this picture isn’t saved on this device.'
}

/** Far less than a pixel of any picture. */
const SAME_ARCMIN = 0.01

/** @returns {boolean} whether the two pass the same light */
const sameLight = (/** @type {Band[]} */ a, /** @type {Band[]} */ b) =>
  a.length === b.length && a.every((band) => b.includes(band))

/**
 * The picture to show a target with, for any scope and filter. The pack's pictures were made for the
 * example gear, keyed by its ids, so your own gear borrows one: by the light a filter passes, and by
 * the narrowest picture that holds the whole frame, one on this device before one that isn't.
 * @param {Pack | null} pack
 * @param {string} targetId
 * @param {Rig} rig
 * @param {Filter} filter
 * @param {ReadonlyMap<string, number>} [sizes]  the size of each image saved
 * @returns {Preview | null} `borrowed` when the picture wasn't made for this frame, and `image.covers`
 *   then says what it spans. null when no picture will do.
 */
export function gearPreview(pack, targetId, rig, filter, sizes) {
  const target = pack?.targets[targetId]
  if (!target || !filter.passes.length) return null
  // A target with a broadband image shows it through every filter.
  const stands = FILTERS.filter((made) => target.fallback || sameLight(made.passes, filter.passes))
    .map((made) => made.id)
    .sort((a, b) => +(b === filter.id) - +(a === filter.id))
  if (!stands.length) return null

  const frame = frameArcmin(rig)
  const holds = (/** @type {[number, number]} */ span) =>
    span[0] >= frame[0] - SAME_ARCMIN && span[1] >= frame[1] - SAME_ARCMIN
  const made = RIGS.find((example) => example.id === rig.id)
  if (made && frameArcmin(made).every((side, i) => Math.abs(side - (frame[i] ?? 0)) < SAME_ARCMIN)) {
    for (const id of stands) {
      const preview = previewFor(pack, targetId, rig.id, id, sizes)
      if (preview) return preview
    }
  }

  /** @type {Preview | null} */
  let narrowest = null
  let least = Infinity
  let onDevice = false
  for (const example of RIGS) {
    for (const id of stands) {
      const preview = previewFor(pack, targetId, example.id, id, sizes)
      if (!preview) continue
      const covers = preview.image.covers ?? frameArcmin(example)
      const area = covers[0] * covers[1]
      if (!holds(covers)) continue
      const here = !!sizes?.has(preview.file)
      if (here === onDevice ? area >= least : onDevice) continue
      onDevice = here
      least = area
      narrowest = { ...preview, image: { ...preview.image, covers }, borrowed: true }
    }
  }
  return narrowest
}

const isSpan = (/** @type {unknown} */ n) => typeof n === 'number' && Number.isFinite(n) && n > 0

/**
 * What the pack says of an image, less a coverage that can't be right: one that isn't a width and a
 * height, or one said of a saved file of another size. That file is from an earlier pack, whose
 * pictures were only the frame, and is still to be replaced.
 */
function believed(/** @type {PackImage} */ image, /** @type {number | undefined} */ saved) {
  const { covers, ...rest } = image
  if (covers === undefined) return image
  const stale = saved !== undefined && image.bytes !== undefined && saved !== image.bytes
  const spans = Array.isArray(covers) && covers.length === 2 && covers.every(isSpan)
  return stale || !spans ? rest : image
}

/**
 * @param {[number, number] | undefined} covers  the sky a picture spans, or undefined for the frame
 * @param {[number, number]} frame  the scope's width and height, in the same unit
 * @param {[number, number]} box  what the picture is shown in, in the same unit
 * @returns {{ width: number, height: number }} the picture's size as percentages of the box's, to be
 *   centered in it
 */
export function pictureSize(covers, frame, box) {
  const [width, height] = covers ?? frame
  return { width: (100 * width) / box[0], height: (100 * height) / box[1] }
}

/**
 * @param {[number, number] | undefined} covers
 * @param {[number, number]} frame
 * @returns {boolean} whether the picture holds the frame at every angle
 */
export function coversTurns(covers, frame) {
  // The pack rounds to a hundredth of an arcminute.
  return !!covers && Math.min(...covers) >= Math.hypot(...frame) - 0.01
}

/**
 * @param {Target[]} targets
 * @param {Record<string, NonNullable<Target['signal']>>} signals  measured brightness, by target id
 * @returns {Target[]} with that brightness, for scoring
 */
export function withSignals(targets, signals) {
  return targets.map((target) => {
    const signal = signals[target.id]
    return signal ? { ...target, signal } : target
  })
}

/**
 * @param {Pack} pack
 * @param {ReadonlyMap<string, number>} saved  the size of each image saved
 * @returns {PackFile[]} the images still to fetch
 */
export function missingFiles(pack, saved) {
  return Object.entries(pack.images).flatMap(([name, { bytes }]) => {
    const size = saved.get(name)
    const current = size !== undefined && (bytes === undefined || size === bytes)
    return current ? [] : [/** @type {PackFile} */ ([name, bytes])]
  })
}

/**
 * A change only in pack.json, such as a new note or credit, has no image to fetch, so nothing
 * would ask for it to be saved.
 * @param {Pack | null} saved
 * @param {Pack | null} offered  null when the server's can't be fetched or read
 * @param {ReadonlyMap<string, number>} sizes  the size of each image saved
 * @returns {Pack | null} the offered pack, when it should replace the saved one now. null on a device
 *   that saved none, while there is an image to fetch, and when the offered pack is older in shape or
 *   lacks a picture the saved one has.
 */
export function packUpdate(saved, offered, sizes) {
  if (!saved || !offered || JSON.stringify(saved) === JSON.stringify(offered)) return null
  // Without a size, an image saved earlier can't be told from the one offered now.
  const described = Object.values(offered.images).every(
    ({ bytes, source }) => bytes !== undefined && source in offered.sources,
  )
  const complete = Object.entries(saved.targets).every(([id, { previews }]) =>
    Object.keys(previews).every((key) => (offered.targets[id]?.previews?.[key] ?? '') in offered.images),
  )
  return described && complete && !missingFiles(offered, sizes).length ? offered : null
}

/**
 * The credits owed for the images on screen (D-35).
 * @param {Pack} pack
 * @param {string[]} files
 * @returns {Credit[]} each once, in the order first met
 */
export function creditsFor(pack, files) {
  /** @type {Map<string, Credit>} */
  const credits = new Map()
  for (const file of files) {
    const image = pack.images[file]
    if (!image) continue
    const source = pack.sources[image.source]
    credits.set(`${image.credit}\n${image.license}`, {
      name: source?.name ?? image.source,
      credit: image.credit,
      license: image.license,
      url: webAddress(source?.url),
      licenseUrl: webAddress(source?.licenseUrl),
    })
  }
  return [...credits.values()]
}

/**
 * @param {number} bytes
 * @returns {string} such as 15 MB
 */
export function sizeText(bytes) {
  const mb = bytes / 1e6
  return `${mb >= 10 ? Math.round(mb) : Math.max(0.1, mb).toFixed(1)} MB`
}
