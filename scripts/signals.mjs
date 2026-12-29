/**
 * `npm run signals`: write the brightness the preview maker measured into src/data/signals.json,
 * from this machine's pack. The app scores targets with that file, not with a downloaded pack.
 *
 * The brightness comes from the narrowband survey, under CC BY-NC-SA 4.0, so it has a file of its
 * own, apart from the target list's CC BY-SA 4.0.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

/** The file, from the repository's root. */
export const SIGNALS = 'src/data/signals.json'
/** The pack's id for the survey that brightness is measured from. */
const SOURCE = 'nsns'
const BANDS = /** @type {const} */ (['ha', 'oiii', 'sii'])

/** @typedef {{ ha: number, oiii: number, sii: number }} Signal */
/** @typedef {Record<'name' | 'credit' | 'url' | 'license' | 'licenseUrl', string>} Source */
/**
 * @typedef {object} MeasuredPack  what this reads of pack.json
 * @property {Record<string, Source>} sources
 * @property {Record<string, { signal?: Signal }>} targets
 */

/**
 * @param {MeasuredPack} pack
 * @returns {[id: string, signal: Signal][]} each measured target, sorted by id
 */
function measured({ targets = {} }) {
  return Object.keys(targets)
    .sort()
    .flatMap((id) => {
      const signal = targets[id]?.signal
      if (!signal) return []
      const ordered = /** @type {Signal} */ (Object.fromEntries(BANDS.map((band) => [band, signal[band]])))
      return [/** @type {[string, Signal]} */ ([id, ordered])]
    })
}

/**
 * @param {MeasuredPack} pack
 * @returns {string} the file's content, one target to a line so that a change reads well
 * @throws {Error} if the pack measured nothing, or doesn't give the survey's terms
 */
export function signalsText(pack) {
  const source = pack.sources?.[SOURCE]
  if (!source) throw new Error(`The preview pack doesn't describe its source "${SOURCE}", so there is no license to give`)
  const targets = measured(pack)
  if (!targets.length) throw new Error('The preview pack has no measured brightness. Make it with: npm run previews')
  const { name, url, credit, license, licenseUrl } = source
  const terms = {
    source: SOURCE,
    name,
    url,
    credit,
    license,
    licenseUrl,
    changes: 'The brightness of the bright part of each target, above the sky around it, scaled from 0 to 1.',
  }
  const head = Object.entries(terms).map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)},`)
  const lines = targets.map(([id, signal]) => {
    const values = BANDS.map((band) => `${JSON.stringify(band)}: ${signal[band]}`)
    return `    ${JSON.stringify(id)}: {${values.join(', ')}}`
  })
  return ['{', ...head, '  "targets": {', lines.join(',\n'), '  }', '}', ''].join('\n')
}

/**
 * @param {MeasuredPack} pack
 * @param {{ targets: Record<string, Signal> }} file  signals.json, read
 * @returns {string[]} the ids whose brightness is not the same in both, sorted
 */
export function differingSignals(pack, file) {
  const made = new Map(measured(pack))
  const ids = new Set([...made.keys(), ...Object.keys(file.targets)])
  return [...ids].filter((id) => BANDS.some((band) => made.get(id)?.[band] !== file.targets[id]?.[band])).sort()
}

const script = process.argv[1]
if (script && import.meta.url === pathToFileURL(resolve(script)).href) {
  const root = fileURLToPath(new URL('..', import.meta.url))
  try {
    const pack = JSON.parse(readFileSync(join(root, 'tools/previews/pack/pack.json'), 'utf8'))
    writeFileSync(join(root, SIGNALS), signalsText(pack))
    console.log(`signals: wrote ${measured(pack).length} targets to ${SIGNALS}`)
  } catch (error) {
    console.error(`signals: ${/** @type {Error} */ (error).message}`)
    process.exitCode = 1
  }
}
