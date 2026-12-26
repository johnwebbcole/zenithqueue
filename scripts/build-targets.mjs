/**
 * Build src/data/targets.json: a hand-picked list, with positions from OpenNGC (or SIMBAD for
 * objects it lacks) and corrected sizes where the catalog's don't suit framing.
 *
 * Run with `npm run targets`. Edit PICKS, never the JSON.
 */
import { writeFile } from 'node:fs/promises'

// The VizieR catalogs cited beside sizes below are at https://vizier.cfa.harvard.edu/viz-bin/VizieR,
// for example ?-source=VII/9.
const OPENNGC =
  'https://raw.githubusercontent.com/mattiaverga/OpenNGC/d839b002484f4de9b3c3ead060df2bf12bc1e072/database_files'

/** @typedef {import('../src/core/target.js').Target} Target */
/** @typedef {import('../src/core/target.js').TargetType} TargetType */
/** @typedef {import('../src/core/target.js').SizeSource} SizeSource */
/** @typedef {{ ra: number, dec: number, size: [number, number] | null, angleDeg: number | null }} CatalogEntry */
/**
 * @typedef {object} Pick
 * @property {string} id
 * @property {TargetType} type
 * @property {string[]} names
 * @property {string | [number, number]} at  OpenNGC name, or a SIMBAD position in degrees
 * @property {[number, number]} [size]  replaces the catalog size
 * @property {SizeSource} [sizeSource]  defaults to 'published' when size is given
 */

/** @type {Pick[]} */
const PICKS = [
  // Planetary nebulae
  {
    id: 'm27',
    type: 'planetary',
    names: ['Dumbbell Nebula', 'M27', 'NGC 6853'],
    at: 'NGC6853',
    size: [8, 5.6],
  },
  { id: 'm57', type: 'planetary', names: ['Ring Nebula', 'M57', 'NGC 6720'], at: 'NGC6720', size: [1.4, 1] },
  {
    id: 'm76',
    type: 'planetary',
    names: ['Little Dumbbell Nebula', 'M76', 'NGC 650'],
    at: 'NGC0650',
    size: [2.7, 1.8],
  },
  { id: 'm97', type: 'planetary', names: ['Owl Nebula', 'M97', 'NGC 3587'], at: 'NGC3587', size: [3.4, 3.3] },
  { id: 'ngc1514', type: 'planetary', names: ['Crystal Ball Nebula', 'NGC 1514'], at: 'NGC1514' },
  { id: 'ngc7293', type: 'planetary', names: ['Helix Nebula', 'NGC 7293'], at: 'NGC7293', size: [25, 25] },
  {
    id: 'jner1',
    type: 'planetary',
    names: ['Jones-Emberson 1', 'PK 164+31.1'],
    at: [119.46507, 53.42138],
    size: [6.3, 6.3],
  },
  {
    id: 'sh2-274',
    type: 'planetary',
    names: ['Medusa Nebula', 'Sh2-274', 'Abell 21'],
    at: [112.26129, 13.24683],
    size: [10.25, 10.25],
  },
  // Supernova remnants
  { id: 'm1', type: 'snr', names: ['Crab Nebula', 'M1', 'NGC 1952'], at: 'NGC1952', size: [7, 4.8] },
  { id: 'ic443', type: 'snr', names: ['Jellyfish Nebula', 'IC 443'], at: 'IC0443' },
  {
    id: 'ngc6960',
    type: 'snr',
    names: ['Western Veil Nebula', 'NGC 6960'],
    at: 'NGC6960',
    // Cederblad 1946 (VizieR VII/231), Ced 182a: 70' x 6'. OpenNGC's 210' x 160' is the whole Veil.
    size: [70, 6],
  },
  { id: 'ngc6992', type: 'snr', names: ['Eastern Veil Nebula', 'NGC 6992'], at: 'NGC6992' },
  {
    id: 'sh2-240',
    type: 'snr',
    names: ['Spaghetti Nebula', 'Simeis 147', 'Sh2-240'],
    at: [84.75, 27.83333],
    size: [180, 180],
  },
  // Emission nebulae
  { id: 'm8', type: 'emission', names: ['Lagoon Nebula', 'M8', 'NGC 6523'], at: 'NGC6523', size: [90, 40] },
  { id: 'm16', type: 'emission', names: ['Eagle Nebula', 'M16', 'NGC 6611'], at: 'NGC6611', size: [70, 50] },
  { id: 'm42', type: 'emission', names: ['Orion Nebula', 'M42', 'NGC 1976'], at: 'NGC1976', size: [65, 60] },
  { id: 'b33', type: 'emission', names: ['Horsehead Nebula', 'Barnard 33'], at: 'B033', size: [8, 6] },
  { id: 'ic1805', type: 'emission', names: ['Heart Nebula', 'IC 1805'], at: 'IC1805', size: [150, 150] },
  { id: 'ic1848', type: 'emission', names: ['Soul Nebula', 'IC 1848'], at: 'IC1848', size: [150, 75] },
  {
    id: 'ic1396',
    type: 'emission',
    names: ['Elephant’s Trunk Nebula', 'IC 1396'],
    at: 'IC1396',
    // Lynds 1965 (VizieR VII/9), LBN 455: 150' x 130'. Sharpless (VII/20), Sh2-131, gives only a
    // maximum diameter, 170'.
    size: [150, 130],
  },
  {
    id: 'ic2177',
    type: 'emission',
    names: ['Seagull Nebula', 'IC 2177'],
    at: 'IC2177',
    // Lynds 1965 (VizieR VII/9), LBN 1033 (S 296, the wings): 150' x 20'. Passed over: Sharpless
    // (VII/20) 200', a maximum diameter only; NGC 2000.0 (VII/118) 120', one side only; and the
    // 20' and 16.5' of LBN 1027 and Cederblad 89c, which are the head alone.
    size: [150, 20],
  },
  { id: 'ic405', type: 'emission', names: ['Flaming Star Nebula', 'IC 405'], at: 'IC0405' },
  { id: 'ic410', type: 'emission', names: ['Tadpoles Nebula', 'IC 410'], at: 'IC0410' },
  { id: 'ic5070', type: 'emission', names: ['Pelican Nebula', 'IC 5070'], at: 'IC5070' },
  { id: 'ngc281', type: 'emission', names: ['Pacman Nebula', 'NGC 281'], at: 'NGC0281' },
  { id: 'ngc1499', type: 'emission', names: ['California Nebula', 'NGC 1499'], at: 'NGC1499' },
  { id: 'ngc2174', type: 'emission', names: ['Monkey Head Nebula', 'NGC 2174'], at: 'NGC2174' },
  // OpenNGC puts NGC 2237 on the nebula's western edge. The cluster NGC 2244 marks its center.
  { id: 'ngc2237', type: 'emission', names: ['Rosette Nebula', 'NGC 2237'], at: 'NGC2244', size: [78, 78] },
  {
    id: 'ngc2264',
    type: 'emission',
    names: ['Cone Nebula', 'Christmas Tree Cluster', 'NGC 2264'],
    at: 'NGC2264',
    size: [40, 40],
  },
  { id: 'ngc2359', type: 'emission', names: ['Thor’s Helmet', 'NGC 2359'], at: 'NGC2359', size: [9, 6] },
  { id: 'ngc6888', type: 'emission', names: ['Crescent Nebula', 'NGC 6888'], at: 'NGC6888', size: [18, 12] },
  {
    id: 'ngc7000',
    type: 'emission',
    names: ['North America Nebula', 'NGC 7000'],
    at: 'NGC7000',
    size: [120, 100],
  },
  { id: 'ngc7635', type: 'emission', names: ['Bubble Nebula', 'NGC 7635'], at: 'NGC7635' },
  {
    id: 'sh2-101',
    type: 'emission',
    names: ['Tulip Nebula', 'Sh2-101'],
    at: [299.97917, 35.27667],
    size: [16, 9],
  },
  {
    id: 'sh2-129',
    type: 'emission',
    names: ['Flying Bat Nebula', 'Sh2-129'],
    at: [317.95, 59.95],
    // Lynds 1965 (VizieR VII/9), LBN 449: 150' x 110'. Sharpless (VII/20), Sh2-129, gives only a
    // maximum diameter, 140'.
    size: [150, 110],
  },
  { id: 'sh2-155', type: 'emission', names: ['Cave Nebula', 'Sh2-155'], at: 'C009', size: [50, 30] },
  // Galaxies
  { id: 'm31', type: 'galaxy', names: ['Andromeda Galaxy', 'M31', 'NGC 224'], at: 'NGC0224' },
  { id: 'm33', type: 'galaxy', names: ['Triangulum Galaxy', 'M33', 'NGC 598'], at: 'NGC0598' },
  { id: 'm51', type: 'galaxy', names: ['Whirlpool Galaxy', 'M51', 'NGC 5194'], at: 'NGC5194' },
  { id: 'm81', type: 'galaxy', names: ['Bode’s Galaxy', 'M81', 'NGC 3031'], at: 'NGC3031' },
  { id: 'm82', type: 'galaxy', names: ['Cigar Galaxy', 'M82', 'NGC 3034'], at: 'NGC3034' },
  { id: 'm101', type: 'galaxy', names: ['Pinwheel Galaxy', 'M101', 'NGC 5457'], at: 'NGC5457' },
  { id: 'm106', type: 'galaxy', names: ['M106', 'NGC 4258'], at: 'NGC4258' },
  // Centered between M65, M66 and NGC 3628. The size is the box, square to north, that holds all
  // three: 43' north to south by 26' east to west. Worked out from each galaxy's position, axes and
  // position angle in OpenNGC (NGC3623, NGC3627 and NGC3628 in the file pinned above).
  {
    id: 'leo-triplet',
    type: 'galaxy',
    names: ['Leo Triplet', 'M65, M66 and NGC 3628'],
    at: [169.9, 13.3],
    size: [43, 26],
  },
  { id: 'ngc891', type: 'galaxy', names: ['Silver Sliver Galaxy', 'NGC 891'], at: 'NGC0891' },
  { id: 'ngc2903', type: 'galaxy', names: ['NGC 2903'], at: 'NGC2903' },
  { id: 'ngc4565', type: 'galaxy', names: ['Needle Galaxy', 'NGC 4565'], at: 'NGC4565' },
  { id: 'ngc6946', type: 'galaxy', names: ['Fireworks Galaxy', 'NGC 6946'], at: 'NGC6946' },
  // Clusters
  {
    id: 'm13',
    type: 'cluster',
    names: ['Hercules Cluster', 'M13', 'NGC 6205'],
    at: 'NGC6205',
    size: [20, 20],
  },
  { id: 'm45', type: 'reflection', names: ['Pleiades', 'M45'], at: 'Mel022', size: [120, 120] },
]

/**
 * @param {string} text  "HH:MM:SS.S" or "+DD:MM:SS"
 * @returns {number}
 */
function sexagesimal(text) {
  const [whole = 0, minutes = 0, seconds = 0] = text.replace(/^[+-]/, '').split(':').map(Number)
  return (text.startsWith('-') ? -1 : 1) * (whole + minutes / 60 + seconds / 3600)
}

/**
 * @param {string} file
 * @returns {Promise<Array<[string, CatalogEntry]>>}
 */
async function readCatalog(file) {
  const response = await fetch(`${OPENNGC}/${file}`)
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`)
  const [, ...rows] = (await response.text()).trim().split('\n')
  return rows.map((row) => {
    const [name = '', , ra = '', dec = '', , long = '', short = '', angle = ''] = row.split(';')
    return [
      name,
      {
        ra: sexagesimal(ra) * 15,
        dec: sexagesimal(dec),
        size: long ? [Number(long), Number(short || long)] : null,
        angleDeg: angle ? Number(angle) : null,
      },
    ]
  })
}

const round = (/** @type {number} */ value) => Number(value.toFixed(5))

const catalog = new Map((await Promise.all(['NGC.csv', 'addendum.csv'].map(readCatalog))).flat())

const targets = PICKS.map((pick) => {
  /** @type {CatalogEntry | undefined} */
  const entry =
    typeof pick.at === 'string'
      ? catalog.get(pick.at)
      : { ra: pick.at[0], dec: pick.at[1], size: null, angleDeg: null }
  if (!entry) throw new Error(`${pick.id}: ${pick.at} is not in OpenNGC`)
  const sizeArcmin = pick.size ?? entry.size
  if (!sizeArcmin) throw new Error(`${pick.id}: no size`)
  /** @type {Target} */
  const target = {
    id: pick.id,
    names: pick.names,
    type: pick.type,
    ra: round(entry.ra),
    dec: round(entry.dec),
    sizeArcmin,
    sizeSource: pick.sizeSource ?? (pick.size ? 'published' : 'catalog'),
  }
  // The catalog's angle describes the catalog's outline, so drop it when the size is replaced.
  if (entry.angleDeg !== null && !pick.size) target.angleDeg = entry.angleDeg
  return target
})

const pack = {
  license: 'CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/',
  credit:
    'Adapted from OpenNGC by Mattia Verga (https://github.com/mattiaverga/OpenNGC), with sizes corrected for framing. Positions of objects outside OpenNGC are from SIMBAD, CDS, Strasbourg.',
  targets,
}
await writeFile(new URL('../src/data/targets.json', import.meta.url), `${JSON.stringify(pack, null, 1)}\n`)
console.log(`Wrote ${targets.length} targets`)
