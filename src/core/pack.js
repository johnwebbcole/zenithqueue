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
 * @returns {{ file: string, image: PackImage, fallback?: string } | null} null when the pack has no
 *   picture of that target through that scope and filter
 */
export function previewFor(pack, targetId, rigId, filterId) {
  const target = pack?.targets[targetId]
  const file = target?.previews[`${rigId}:${filterId}`]
  const image = file === undefined ? undefined : pack?.images[file]
  if (!file || !image) return null
  return target?.fallback ? { file, image, fallback: target.fallback } : { file, image }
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
