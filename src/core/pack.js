/**
 * Reading the preview pack that tools/previews makes. Its README describes pack.json.
 */

/** @typedef {import('./target.js').Target} Target */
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

/**
 * @param {Pack | null} pack
 * @param {string} targetId
 * @param {string} rigId
 * @param {string} filterId
 * @param {ReadonlyMap<string, number>} [sizes]  the size of each image saved
 * @returns {{ file: string, image: PackImage, fallback?: string } | null} null when the pack has no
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
 * @param {Pack | null} pack
 * @returns {Target[]} with the brightness the pack measured, for scoring
 */
export function withSignals(targets, pack) {
  if (!pack) return targets
  return targets.map((target) => {
    const signal = pack.targets[target.id]?.signal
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
 * A change only in pack.json, such as a new note or brightness, has no image to fetch, so nothing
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
