/**
 * Build src/data/targets.json: a hand-picked list, with positions and sizes from OpenNGC, from the
 * catalogs in target-catalogs.mjs, or from SIMBAD, and corrected sizes where those don't suit framing.
 *
 * Run with `npm run targets`. Edit PICKS, never the JSON.
 */
import { writeFile } from 'node:fs/promises'
import { CATALOGS, catalogRow, frameBox, parseVizier, sourcesOf } from './target-catalogs.mjs'

// The VizieR catalogs named below are at https://vizier.cfa.harvard.edu/viz-bin/VizieR, for example
// ?-source=VII/9. CDS's own host is also fine when it is up.
const VIZIER = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv'
const OPENNGC =
  'https://raw.githubusercontent.com/mattiaverga/OpenNGC/d839b002484f4de9b3c3ead060df2bf12bc1e072/database_files'

/** @typedef {import('../src/core/target.js').Target} Target */
/** @typedef {import('../src/core/target.js').TargetType} TargetType */
/** @typedef {import('../src/core/target.js').SizeSource} SizeSource */
/** @typedef {import('./target-catalogs.mjs').CatalogEntry} CatalogEntry */
/**
 * @typedef {object} Pick
 * @property {string} id
 * @property {TargetType} type
 * @property {string[]} names
 * @property {string | [number, number]} [at]  OpenNGC name, a catalog row such as 'sh2:171', or a
 * SIMBAD position in degrees
 * @property {string[]} [frame]  OpenNGC names that share a frame, instead of `at`
 * @property {string} [sizeFrom]  the catalog row whose size replaces the one at `at`
 * @property {[number, number]} [size]  replaces the catalog size
 * @property {SizeSource} [sizeSource]  defaults to 'published' when size is given
 * @property {string} [sizeCites]  a work a typed `size` is taken from, by its id on the credits page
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
    sizeCites: 'ced',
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
    // Lynds 1965, LBN 1033 (S 296, the wings): 150' x 20', centered so that it also reaches the head,
    // which is 45' away. Passed over for size: Sharpless 200', a maximum diameter only.
    at: 'lbn:1033',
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
  // More emission nebulae
  // Northern: Sharpless and Lynds. A `sizeFrom` row is the same nebula, centered nearby.
  { id: 'sh2-54', type: 'emission', names: ['Sh2-54'], at: 'sh2:54' },
  { id: 'sh2-46', type: 'emission', names: ['Sh2-46'], at: 'sh2:46', sizeFrom: 'lbn:58' },
  { id: 'sh2-82', type: 'emission', names: ['Little Cocoon Nebula', 'Sh2-82'], at: 'sh2:82', sizeFrom: 'lbn:128' },
  { id: 'sh2-86', type: 'emission', names: ['Sh2-86', 'NGC 6820'], at: 'NGC6823', sizeFrom: 'lbn:135' },
  { id: 'sh2-108', type: 'emission', names: ['Sadr Region', 'Sh2-108'], at: 'sh2:108' },
  { id: 'sh2-112', type: 'emission', names: ['Sh2-112'], at: 'sh2:112', sizeFrom: 'lbn:337' },
  { id: 'sh2-115', type: 'emission', names: ['Sh2-115'], at: 'sh2:115', sizeFrom: 'lbn:358' },
  { id: 'sh2-119', type: 'emission', names: ['Sh2-119'], at: 'lbn:391' },
  { id: 'sh2-124', type: 'emission', names: ['Sh2-124'], at: 'sh2:124' },
  { id: 'sh2-126', type: 'emission', names: ['Sh2-126'], at: 'sh2:126' },
  { id: 'sh2-132', type: 'emission', names: ['Lion Nebula', 'Sh2-132'], at: 'lbn:473' },
  { id: 'sh2-134', type: 'emission', names: ['Sh2-134'], at: 'sh2:134' },
  { id: 'sh2-140', type: 'emission', names: ['Sh2-140'], at: 'sh2:140', sizeFrom: 'lbn:505' },
  { id: 'sh2-154', type: 'emission', names: ['Sh2-154'], at: 'sh2:154', sizeFrom: 'lbn:521' },
  { id: 'sh2-157', type: 'emission', names: ['Lobster Claw Nebula', 'Sh2-157'], at: 'sh2:157', sizeFrom: 'lbn:536' },
  { id: 'sh2-161', type: 'emission', names: ['Sh2-161'], at: 'sh2:161', sizeFrom: 'lbn:547' },
  { id: 'sh2-170', type: 'emission', names: ['Little Rosette Nebula', 'Sh2-170'], at: 'sh2:170', sizeFrom: 'lbn:577' },
  { id: 'sh2-171', type: 'emission', names: ['NGC 7822', 'Sh2-171'], at: 'lbn:582' },
  { id: 'sh2-173', type: 'emission', names: ['Sh2-173'], at: 'sh2:173', sizeFrom: 'lbn:593' },
  { id: 'sh2-205', type: 'emission', names: ['Sh2-205'], at: 'sh2:205' },
  { id: 'sh2-232', type: 'emission', names: ['Sh2-232'], at: 'sh2:232', sizeFrom: 'lbn:805' },
  { id: 'sh2-261', type: 'emission', names: ['Lower’s Nebula', 'Sh2-261'], at: 'sh2:261', sizeFrom: 'lbn:863' },
  { id: 'sh2-280', type: 'emission', names: ['Sh2-280'], at: 'sh2:280', sizeFrom: 'lbn:970' },
  { id: 'sh2-282', type: 'emission', names: ['Sh2-282'], at: 'sh2:282', sizeFrom: 'lbn:978' },
  { id: 'sh2-284', type: 'emission', names: ['Sh2-284'], at: 'sh2:284' },
  { id: 'sh2-302', type: 'emission', names: ['Sh2-302'], at: 'sh2:302', sizeFrom: 'lbn:1046' },
  { id: 'sh2-308', type: 'emission', names: ['Dolphin Head Nebula', 'Sh2-308'], at: 'sh2:308' },
  // NGC and IC objects
  { id: 'ic63', type: 'emission', names: ['Gamma Cassiopeiae Nebula', 'IC 59 and IC 63'], frame: ['IC0059', 'IC0063'] },
  { id: 'ic1795', type: 'emission', names: ['Fish Head Nebula', 'IC 1795'], at: 'IC1795' },
  { id: 'ic5068', type: 'emission', names: ['IC 5068'], at: 'IC5068' },
  { id: 'ic5146', type: 'emission', names: ['Cocoon Nebula', 'IC 5146'], at: 'IC5146' },
  { id: 'ngc1491', type: 'emission', names: ['NGC 1491'], at: 'NGC1491' },
  { id: 'ngc1931', type: 'emission', names: ['Spider and Fly Nebulae', 'IC 417 and NGC 1931'], frame: ['IC0417', 'NGC1931'] },
  { id: 'ngc1977', type: 'emission', names: ['Running Man Nebula', 'NGC 1977'], frame: ['NGC1973', 'NGC1975', 'NGC1977'] },
  { id: 'ngc2024', type: 'emission', names: ['Flame Nebula', 'NGC 2024'], at: 'NGC2024' },
  { id: 'ngc6514', type: 'emission', names: ['Trifid Nebula', 'M20', 'NGC 6514'], at: 'NGC6514' },
  { id: 'ngc6559', type: 'emission', names: ['NGC 6559'], at: 'NGC6559' },
  { id: 'ngc6618', type: 'emission', names: ['Omega Nebula', 'M17', 'NGC 6618'], at: 'NGC6618', sizeFrom: 'lbn:60' },
  { id: 'ngc7380', type: 'emission', names: ['Wizard Nebula', 'NGC 7380'], at: 'NGC7380' },
  { id: 'ngc7538', type: 'emission', names: ['NGC 7538'], at: 'NGC7538' },
  // Southern, mostly from Rodgers, Campbell and Whiteoak
  { id: 'ic2944', type: 'emission', names: ['Running Chicken Nebula', 'IC 2944'], at: 'IC2944', sizeFrom: 'rcw:62' },
  { id: 'ic4628', type: 'emission', names: ['Prawn Nebula', 'IC 4628'], at: 'IC4628' },
  { id: 'ngc2070', type: 'emission', names: ['Tarantula Nebula', 'NGC 2070'], at: 'NGC2070' },
  { id: 'ngc2467', type: 'emission', names: ['Skull and Crossbones Nebula', 'NGC 2467'], at: 'NGC2467', sizeFrom: 'rcw:16' },
  { id: 'ngc3199', type: 'emission', names: ['NGC 3199'], at: 'NGC3199' },
  { id: 'ngc3372', type: 'emission', names: ['Carina Nebula', 'NGC 3372'], at: 'NGC3372' },
  { id: 'ngc3576', type: 'emission', names: ['Statue of Liberty Nebula', 'NGC 3576 and NGC 3603'], at: 'rcw:57' },
  { id: 'ngc6188', type: 'emission', names: ['Rim Nebula', 'NGC 6188'], at: 'NGC6188' },
  { id: 'ngc6334', type: 'emission', names: ['Cat’s Paw Nebula', 'NGC 6334'], at: 'NGC6334', sizeFrom: 'rcw:127' },
  { id: 'ngc6357', type: 'emission', names: ['War and Peace Nebula', 'NGC 6357'], at: 'rcw:131' },
  { id: 'rcw27', type: 'emission', names: ['RCW 27'], at: 'rcw:27' },
  { id: 'rcw33', type: 'emission', names: ['RCW 33'], at: 'rcw:33' },
  { id: 'rcw49', type: 'emission', names: ['RCW 49'], at: 'rcw:49' },
  { id: 'rcw59', type: 'emission', names: ['RCW 59'], at: 'rcw:59' },
  { id: 'rcw104', type: 'emission', names: ['RCW 104'], at: 'rcw:104' },
  { id: 'rcw105', type: 'emission', names: ['RCW 105'], at: 'rcw:105' },
  { id: 'rcw119', type: 'emission', names: ['RCW 119'], at: 'rcw:119' },
  { id: 'rcw129', type: 'emission', names: ['RCW 129'], at: 'rcw:129' },
  { id: 'rcw132', type: 'emission', names: ['RCW 132'], at: 'rcw:132' },
  // More reflection nebulae
  { id: 'ngc7023', type: 'reflection', names: ['Iris Nebula', 'NGC 7023'], at: 'NGC7023', sizeFrom: 'vdb:139' },
  { id: 'm78', type: 'reflection', names: ['M78', 'NGC 2068'], at: 'NGC2068', sizeFrom: 'vdb:59' },
  { id: 'ngc1909', type: 'reflection', names: ['Witch Head Nebula', 'NGC 1909', 'IC 2118'], at: 'NGC1909' },
  { id: 'ngc1333', type: 'reflection', names: ['NGC 1333'], at: 'NGC1333' },
  { id: 'ngc1579', type: 'reflection', names: ['Northern Trifid', 'NGC 1579'], at: 'NGC1579' },
  { id: 'ngc2023', type: 'reflection', names: ['NGC 2023'], at: 'NGC2023' },
  { id: 'ngc2261', type: 'reflection', names: ['Hubble’s Variable Nebula', 'NGC 2261'], at: 'NGC2261' },
  { id: 'ngc6727', type: 'reflection', names: ['Corona Australis Nebula', 'NGC 6727'], at: 'NGC6727' },
  { id: 'ngc6914', type: 'reflection', names: ['NGC 6914'], at: 'NGC6914', sizeFrom: 'vdb:132' },
  { id: 'ngc7129', type: 'reflection', names: ['NGC 7129'], at: 'NGC7129', sizeFrom: 'vdb:146' },
  { id: 'ic348', type: 'reflection', names: ['IC 348'], at: 'IC0348' },
  { id: 'ic1287', type: 'reflection', names: ['IC 1287'], at: 'IC1287' },
  { id: 'ic2220', type: 'reflection', names: ['Toby Jug Nebula', 'IC 2220'], at: 'IC2220' },
  { id: 'ic4592', type: 'reflection', names: ['Blue Horsehead Nebula', 'IC 4592'], at: 'IC4592' },
  { id: 'ic4604', type: 'reflection', names: ['Rho Ophiuchi Nebula', 'IC 4604'], at: 'IC4604' },
  { id: 'vdb1', type: 'reflection', names: ['vdB 1'], at: 'vdb:1' },
  { id: 'vdb14', type: 'reflection', names: ['vdB 14'], at: 'vdb:14' },
  { id: 'vdb15', type: 'reflection', names: ['vdB 15'], at: 'vdb:15' },
  { id: 'vdb30', type: 'reflection', names: ['vdB 30'], at: 'vdb:30' },
  { id: 'vdb49', type: 'reflection', names: ['vdB 49'], at: 'vdb:49' },
  { id: 'vdb129', type: 'reflection', names: ['vdB 129'], at: 'vdb:129' },
  { id: 'vdb134', type: 'reflection', names: ['vdB 134'], at: 'vdb:134' },
  { id: 'vdb140', type: 'reflection', names: ['vdB 140'], at: 'vdb:140' },
  { id: 'vdb141', type: 'reflection', names: ['Ghost Nebula', 'vdB 141'], at: 'vdb:141' },
  { id: 'vdb152', type: 'reflection', names: ['Wolf’s Cave Nebula', 'vdB 152'], at: 'vdb:152' },
  // More planetary nebulae
  { id: 'ngc246', type: 'planetary', names: ['Skull Nebula', 'NGC 246'], at: 'pn:NGC 246' },
  { id: 'ngc1360', type: 'planetary', names: ['Robin’s Egg Nebula', 'NGC 1360'], at: 'pn:NGC 1360' },
  { id: 'ngc5189', type: 'planetary', names: ['Spiral Planetary Nebula', 'NGC 5189'], at: 'pn:NGC 5189' },
  { id: 'ngc6781', type: 'planetary', names: ['NGC 6781'], at: 'pn:NGC 6781' },
  { id: 'ic5148', type: 'planetary', names: ['IC 5148'], at: 'pn:IC 5148-50' },
  // Sharpless’s position: Acker’s (V/84) is 15' west of the nebula.
  { id: 'sh2-71', type: 'planetary', names: ['Sh2-71'], at: 'sh2:71', sizeFrom: 'pn:Sh 2- 71' },
  { id: 'sh2-176', type: 'planetary', names: ['Sh2-176'], at: 'pn:Sh 2-176' },
  { id: 'sh2-188', type: 'planetary', names: ['Sh2-188'], at: 'sh2:188' },
  { id: 'sh2-216', type: 'planetary', names: ['Sh2-216'], at: 'sh2:216' },
  { id: 'abell7', type: 'planetary', names: ['Abell 7'], at: 'pn:A 7' },
  { id: 'abell13', type: 'planetary', names: ['Abell 13'], at: 'pn:A 13' },
  { id: 'abell24', type: 'planetary', names: ['Abell 24'], at: 'pn:A 24' },
  { id: 'abell28', type: 'planetary', names: ['Abell 28'], at: 'pn:A 28' },
  { id: 'abell29', type: 'planetary', names: ['Abell 29'], at: 'pn:A 29' },
  { id: 'abell31', type: 'planetary', names: ['Abell 31'], at: 'pn:A 31' },
  { id: 'abell33', type: 'planetary', names: ['Abell 33'], at: 'pn:A 33' },
  { id: 'abell34', type: 'planetary', names: ['Abell 34'], at: 'pn:A 34' },
  { id: 'abell35', type: 'planetary', names: ['Abell 35'], at: 'pn:A 35' },
  { id: 'abell36', type: 'planetary', names: ['Abell 36'], at: 'pn:A 36' },
  { id: 'abell39', type: 'planetary', names: ['Abell 39'], at: 'pn:A 39' },
  { id: 'abell61', type: 'planetary', names: ['Abell 61'], at: 'pn:A 61' },
  { id: 'abell66', type: 'planetary', names: ['Abell 66'], at: 'pn:A 66' },
  { id: 'abell71', type: 'planetary', names: ['Abell 71'], at: 'pn:A 71' },
  { id: 'abell72', type: 'planetary', names: ['Abell 72'], at: 'pn:A 72' },
  { id: 'abell74', type: 'planetary', names: ['Abell 74'], at: 'pn:A 74' },
  { id: 'jn1', type: 'planetary', names: ['Jones 1', 'PK 104-29.1'], at: 'pn:Jn 1' },
  // More supernova remnants
  { id: 'ctb1', type: 'snr', names: ['CTB 1', 'Abell 85'], at: 'snr:G116.9+00.2' },
  { id: 'cta1', type: 'snr', names: ['CTA 1'], at: 'snr:G119.5+10.2' },
  { id: 'hb9', type: 'snr', names: ['HB 9'], at: 'snr:G160.9+02.6' },
  { id: 'w63', type: 'snr', names: ['W63'], at: 'snr:G082.2+05.3' },
  { id: 'g206', type: 'snr', names: ['PKS 0646+06', 'G206.9+2.3'], at: 'snr:G206.9+02.3' },
  { id: 'puppis-a', type: 'snr', names: ['Puppis A'], at: 'snr:G260.4-03.4' },
  { id: 'rcw86', type: 'snr', names: ['RCW 86'], at: 'snr:G315.4-02.3' },
  { id: 'sn1006', type: 'snr', names: ['SN 1006 Remnant'], at: 'snr:G327.6+14.6' },
  { id: 'ngc2736', type: 'snr', names: ['Pencil Nebula', 'NGC 2736'], at: 'NGC2736' },
  // More galaxies. A `frame` is the box that holds everything named.
  { id: 'ic342', type: 'galaxy', names: ['Hidden Galaxy', 'IC 342'], at: 'IC0342' },
  { id: 'ic1613', type: 'galaxy', names: ['IC 1613'], at: 'IC1613' },
  { id: 'ic2574', type: 'galaxy', names: ['Coddington’s Nebula', 'IC 2574'], at: 'IC2574' },
  { id: 'ngc55', type: 'galaxy', names: ['NGC 55'], at: 'NGC0055' },
  { id: 'ngc134', type: 'galaxy', names: ['NGC 134'], at: 'NGC0134' },
  { id: 'ngc147', type: 'galaxy', names: ['NGC 147'], at: 'NGC0147' },
  { id: 'ngc185', type: 'galaxy', names: ['NGC 185'], at: 'NGC0185' },
  { id: 'ngc247', type: 'galaxy', names: ['NGC 247'], at: 'NGC0247' },
  { id: 'ngc253', type: 'galaxy', names: ['Sculptor Galaxy', 'NGC 253'], at: 'NGC0253' },
  { id: 'ngc300', type: 'galaxy', names: ['NGC 300'], at: 'NGC0300' },
  { id: 'm74', type: 'galaxy', names: ['M74', 'NGC 628'], at: 'NGC0628' },
  { id: 'ngc925', type: 'galaxy', names: ['NGC 925'], at: 'NGC0925' },
  { id: 'm77', type: 'galaxy', names: ['M77', 'NGC 1068'], at: 'NGC1068' },
  { id: 'ngc1097', type: 'galaxy', names: ['NGC 1097'], at: 'NGC1097' },
  { id: 'ngc1300', type: 'galaxy', names: ['NGC 1300'], at: 'NGC1300' },
  { id: 'ngc1313', type: 'galaxy', names: ['NGC 1313'], at: 'NGC1313' },
  { id: 'ngc1316', type: 'galaxy', names: ['Fornax A', 'NGC 1316'], at: 'NGC1316' },
  { id: 'ngc1365', type: 'galaxy', names: ['NGC 1365'], at: 'NGC1365' },
  { id: 'ngc1399', type: 'galaxy', names: ['NGC 1399'], at: 'NGC1399' },
  { id: 'ngc1532', type: 'galaxy', names: ['NGC 1532'], at: 'NGC1532' },
  { id: 'ngc1560', type: 'galaxy', names: ['NGC 1560'], at: 'NGC1560' },
  { id: 'ngc2403', type: 'galaxy', names: ['NGC 2403'], at: 'NGC2403' },
  { id: 'ngc2683', type: 'galaxy', names: ['NGC 2683'], at: 'NGC2683' },
  { id: 'ngc2841', type: 'galaxy', names: ['NGC 2841'], at: 'NGC2841' },
  { id: 'ngc2997', type: 'galaxy', names: ['NGC 2997'], at: 'NGC2997' },
  { id: 'ngc3079', type: 'galaxy', names: ['NGC 3079'], at: 'NGC3079' },
  { id: 'ngc3109', type: 'galaxy', names: ['NGC 3109'], at: 'NGC3109' },
  { id: 'ngc3115', type: 'galaxy', names: ['Spindle Galaxy', 'NGC 3115'], at: 'NGC3115' },
  { id: 'ngc3184', type: 'galaxy', names: ['NGC 3184'], at: 'NGC3184' },
  { id: 'm95', type: 'galaxy', names: ['M95', 'NGC 3351'], at: 'NGC3351' },
  { id: 'm96', type: 'galaxy', names: ['M96', 'NGC 3368'], at: 'NGC3368' },
  { id: 'm105', type: 'galaxy', names: ['M105 Group', 'M105, NGC 3384 and NGC 3389'], frame: ['NGC3379', 'NGC3384', 'NGC3389'] },
  { id: 'ngc3521', type: 'galaxy', names: ['NGC 3521'], at: 'NGC3521' },
  { id: 'ngc3621', type: 'galaxy', names: ['NGC 3621'], at: 'NGC3621' },
  { id: 'm109', type: 'galaxy', names: ['M109', 'NGC 3992'], at: 'NGC3992' },
  { id: 'antennae', type: 'galaxy', names: ['Antennae Galaxies', 'NGC 4038 and NGC 4039'], frame: ['NGC4038', 'NGC4039'] },
  { id: 'm98', type: 'galaxy', names: ['M98', 'NGC 4192'], at: 'NGC4192' },
  { id: 'ngc4214', type: 'galaxy', names: ['NGC 4214'], at: 'NGC4214' },
  { id: 'ngc4236', type: 'galaxy', names: ['NGC 4236'], at: 'NGC4236' },
  { id: 'ngc4244', type: 'galaxy', names: ['NGC 4244'], at: 'NGC4244' },
  { id: 'm99', type: 'galaxy', names: ['M99', 'NGC 4254'], at: 'NGC4254' },
  { id: 'm61', type: 'galaxy', names: ['M61', 'NGC 4303'], at: 'NGC4303' },
  { id: 'm100', type: 'galaxy', names: ['M100', 'NGC 4321'], at: 'NGC4321' },
  { id: 'markarian', type: 'galaxy', names: ['Markarian’s Chain', 'M84 and M86'], frame: ['NGC4374', 'NGC4406', 'NGC4435', 'NGC4438', 'NGC4461', 'NGC4473', 'NGC4477'] },
  { id: 'ngc4449', type: 'galaxy', names: ['NGC 4449'], at: 'NGC4449' },
  { id: 'm49', type: 'galaxy', names: ['M49', 'NGC 4472'], at: 'NGC4472' },
  { id: 'm87', type: 'galaxy', names: ['M87', 'NGC 4486'], at: 'NGC4486' },
  { id: 'ngc4490', type: 'galaxy', names: ['Cocoon Galaxy', 'NGC 4490 and NGC 4485'], frame: ['NGC4485', 'NGC4490'] },
  { id: 'm88', type: 'galaxy', names: ['M88', 'NGC 4501'], at: 'NGC4501' },
  { id: 'ngc4517', type: 'galaxy', names: ['NGC 4517'], at: 'NGC4517' },
  { id: 'ngc4559', type: 'galaxy', names: ['NGC 4559'], at: 'NGC4559' },
  { id: 'm90', type: 'galaxy', names: ['M90', 'NGC 4569'], at: 'NGC4569' },
  { id: 'm104', type: 'galaxy', names: ['Sombrero Galaxy', 'M104', 'NGC 4594'], at: 'NGC4594' },
  { id: 'ngc4631', type: 'galaxy', names: ['Whale and Hockey Stick Galaxies', 'NGC 4631 and NGC 4656'], frame: ['NGC4631', 'NGC4656'] },
  { id: 'ngc4725', type: 'galaxy', names: ['NGC 4725'], at: 'NGC4725' },
  { id: 'm94', type: 'galaxy', names: ['M94', 'NGC 4736'], at: 'NGC4736' },
  { id: 'm64', type: 'galaxy', names: ['Black Eye Galaxy', 'M64', 'NGC 4826'], at: 'NGC4826' },
  { id: 'ngc4945', type: 'galaxy', names: ['NGC 4945'], at: 'NGC4945' },
  { id: 'ngc5033', type: 'galaxy', names: ['NGC 5033'], at: 'NGC5033' },
  { id: 'm63', type: 'galaxy', names: ['Sunflower Galaxy', 'M63', 'NGC 5055'], at: 'NGC5055' },
  { id: 'ngc5128', type: 'galaxy', names: ['Centaurus A', 'NGC 5128'], at: 'NGC5128' },
  { id: 'm83', type: 'galaxy', names: ['Southern Pinwheel Galaxy', 'M83', 'NGC 5236'], at: 'NGC5236' },
  { id: 'ngc5907', type: 'galaxy', names: ['NGC 5907'], at: 'NGC5907' },
  { id: 'ngc6503', type: 'galaxy', names: ['NGC 6503'], at: 'NGC6503' },
  { id: 'ngc6744', type: 'galaxy', names: ['NGC 6744'], at: 'NGC6744' },
  { id: 'ngc6822', type: 'galaxy', names: ['Barnard’s Galaxy', 'NGC 6822'], at: 'NGC6822' },
  { id: 'hcg92', type: 'galaxy', names: ['Stephan’s Quintet', 'HCG 92'], at: 'HCG092' },
  { id: 'ngc7331', type: 'galaxy', names: ['NGC 7331'], at: 'NGC7331' },
  { id: 'ngc7640', type: 'galaxy', names: ['NGC 7640'], at: 'NGC7640' },
  { id: 'ngc7793', type: 'galaxy', names: ['NGC 7793'], at: 'NGC7793' },
  // More clusters
  // Globular
  { id: 'm2', type: 'cluster', names: ['M2', 'NGC 7089'], at: 'NGC7089' },
  { id: 'm3', type: 'cluster', names: ['M3', 'NGC 5272'], at: 'NGC5272' },
  { id: 'm4', type: 'cluster', names: ['M4', 'NGC 6121'], at: 'NGC6121' },
  { id: 'm5', type: 'cluster', names: ['M5', 'NGC 5904'], at: 'NGC5904' },
  { id: 'm9', type: 'cluster', names: ['M9', 'NGC 6333'], at: 'NGC6333' },
  { id: 'm10', type: 'cluster', names: ['M10', 'NGC 6254'], at: 'NGC6254' },
  { id: 'm12', type: 'cluster', names: ['M12', 'NGC 6218'], at: 'NGC6218' },
  { id: 'm14', type: 'cluster', names: ['M14', 'NGC 6402'], at: 'NGC6402' },
  { id: 'm15', type: 'cluster', names: ['M15', 'NGC 7078'], at: 'NGC7078' },
  { id: 'm19', type: 'cluster', names: ['M19', 'NGC 6273'], at: 'NGC6273' },
  { id: 'm22', type: 'cluster', names: ['M22', 'NGC 6656'], at: 'NGC6656' },
  { id: 'm28', type: 'cluster', names: ['M28', 'NGC 6626'], at: 'NGC6626' },
  { id: 'm30', type: 'cluster', names: ['M30', 'NGC 7099'], at: 'NGC7099' },
  { id: 'm53', type: 'cluster', names: ['M53', 'NGC 5024'], at: 'NGC5024' },
  { id: 'm54', type: 'cluster', names: ['M54', 'NGC 6715'], at: 'NGC6715' },
  { id: 'm55', type: 'cluster', names: ['M55', 'NGC 6809'], at: 'NGC6809' },
  { id: 'm56', type: 'cluster', names: ['M56', 'NGC 6779'], at: 'NGC6779' },
  { id: 'm62', type: 'cluster', names: ['M62', 'NGC 6266'], at: 'NGC6266' },
  { id: 'm68', type: 'cluster', names: ['M68', 'NGC 4590'], at: 'NGC4590' },
  { id: 'm69', type: 'cluster', names: ['M69', 'NGC 6637'], at: 'NGC6637' },
  { id: 'm70', type: 'cluster', names: ['M70', 'NGC 6681'], at: 'NGC6681' },
  { id: 'm71', type: 'cluster', names: ['M71', 'NGC 6838'], at: 'NGC6838' },
  { id: 'm72', type: 'cluster', names: ['M72', 'NGC 6981'], at: 'NGC6981' },
  { id: 'm75', type: 'cluster', names: ['M75', 'NGC 6864'], at: 'NGC6864' },
  { id: 'm79', type: 'cluster', names: ['M79', 'NGC 1904'], at: 'NGC1904' },
  { id: 'm80', type: 'cluster', names: ['M80', 'NGC 6093'], at: 'NGC6093' },
  { id: 'm92', type: 'cluster', names: ['M92', 'NGC 6341'], at: 'NGC6341' },
  { id: 'm107', type: 'cluster', names: ['M107', 'NGC 6171'], at: 'NGC6171' },
  { id: 'ngc104', type: 'cluster', names: ['47 Tucanae', 'NGC 104'], at: 'NGC0104' },
  { id: 'ngc288', type: 'cluster', names: ['NGC 288'], at: 'NGC0288' },
  { id: 'ngc5139', type: 'cluster', names: ['Omega Centauri', 'NGC 5139'], at: 'NGC5139' },
  { id: 'ngc6397', type: 'cluster', names: ['NGC 6397'], at: 'NGC6397' },
  { id: 'ngc6752', type: 'cluster', names: ['NGC 6752'], at: 'NGC6752' },
  // Open. Sizes are Dias’s: OpenNGC often gives only the core.
  { id: 'm6', type: 'cluster', names: ['Butterfly Cluster', 'M6', 'NGC 6405'], at: 'NGC6405', sizeFrom: 'ocl:NGC 6405' },
  { id: 'm7', type: 'cluster', names: ['Ptolemy’s Cluster', 'M7', 'NGC 6475'], at: 'NGC6475', sizeFrom: 'ocl:NGC 6475' },
  { id: 'm11', type: 'cluster', names: ['Wild Duck Cluster', 'M11', 'NGC 6705'], at: 'NGC6705', sizeFrom: 'ocl:NGC 6705' },
  { id: 'm21', type: 'cluster', names: ['M21', 'NGC 6531'], at: 'NGC6531', sizeFrom: 'ocl:NGC 6531' },
  { id: 'm23', type: 'cluster', names: ['M23', 'NGC 6494'], at: 'NGC6494', sizeFrom: 'ocl:NGC 6494' },
  { id: 'm26', type: 'cluster', names: ['M26', 'NGC 6694'], at: 'NGC6694', sizeFrom: 'ocl:NGC 6694' },
  { id: 'm29', type: 'cluster', names: ['M29', 'NGC 6913'], at: 'NGC6913', sizeFrom: 'ocl:NGC 6913' },
  { id: 'm34', type: 'cluster', names: ['M34', 'NGC 1039'], at: 'NGC1039', sizeFrom: 'ocl:NGC 1039' },
  { id: 'm35', type: 'cluster', names: ['M35', 'NGC 2168'], at: 'NGC2168', sizeFrom: 'ocl:NGC 2168' },
  { id: 'm36', type: 'cluster', names: ['M36', 'NGC 1960'], at: 'NGC1960', sizeFrom: 'ocl:NGC 1960' },
  { id: 'm37', type: 'cluster', names: ['M37', 'NGC 2099'], at: 'NGC2099', sizeFrom: 'ocl:NGC 2099' },
  { id: 'm38', type: 'cluster', names: ['M38', 'NGC 1912'], at: 'NGC1912', sizeFrom: 'ocl:NGC 1912' },
  { id: 'm39', type: 'cluster', names: ['M39', 'NGC 7092'], at: 'NGC7092', sizeFrom: 'ocl:NGC 7092' },
  { id: 'm41', type: 'cluster', names: ['M41', 'NGC 2287'], at: 'NGC2287', sizeFrom: 'ocl:NGC 2287' },
  { id: 'm44', type: 'cluster', names: ['Beehive Cluster', 'M44', 'NGC 2632'], at: 'NGC2632', sizeFrom: 'ocl:NGC 2632' },
  { id: 'm46', type: 'cluster', names: ['M46', 'NGC 2437'], at: 'NGC2437', sizeFrom: 'ocl:NGC 2437' },
  { id: 'm47', type: 'cluster', names: ['M47', 'NGC 2422'], at: 'NGC2422', sizeFrom: 'ocl:NGC 2422' },
  { id: 'm48', type: 'cluster', names: ['M48', 'NGC 2548'], at: 'NGC2548', sizeFrom: 'ocl:NGC 2548' },
  { id: 'm50', type: 'cluster', names: ['M50', 'NGC 2323'], at: 'NGC2323', sizeFrom: 'ocl:NGC 2323' },
  { id: 'm52', type: 'cluster', names: ['M52', 'NGC 7654'], at: 'NGC7654', sizeFrom: 'ocl:NGC 7654' },
  { id: 'm67', type: 'cluster', names: ['M67', 'NGC 2682'], at: 'NGC2682', sizeFrom: 'ocl:NGC 2682' },
  { id: 'm93', type: 'cluster', names: ['M93', 'NGC 2447'], at: 'NGC2447', sizeFrom: 'ocl:NGC 2447' },
  { id: 'm103', type: 'cluster', names: ['M103', 'NGC 581'], at: 'NGC0581', sizeFrom: 'ocl:NGC 581' },
  { id: 'm25', type: 'cluster', names: ['M25', 'IC 4725'], at: 'IC4725', sizeFrom: 'ocl:IC 4725' },
  { id: 'double-cluster', type: 'cluster', names: ['Double Cluster', 'NGC 869 and NGC 884'], at: 'C014' },
  { id: 'ngc457', type: 'cluster', names: ['Owl Cluster', 'NGC 457'], at: 'NGC0457', sizeFrom: 'ocl:NGC 457' },
  { id: 'ngc3532', type: 'cluster', names: ['Wishing Well Cluster', 'NGC 3532'], at: 'NGC3532', sizeFrom: 'ocl:NGC 3532' },
  { id: 'ngc3766', type: 'cluster', names: ['Pearl Cluster', 'NGC 3766'], at: 'NGC3766', sizeFrom: 'ocl:NGC 3766' },
  { id: 'ngc4755', type: 'cluster', names: ['Jewel Box', 'NGC 4755'], at: 'NGC4755', sizeFrom: 'ocl:NGC 4755' },
  { id: 'ngc6819', type: 'cluster', names: ['Foxhead Cluster', 'NGC 6819'], at: 'NGC6819', sizeFrom: 'ocl:NGC 6819' },
  { id: 'ngc7789', type: 'cluster', names: ['NGC 7789'], at: 'NGC7789', sizeFrom: 'ocl:NGC 7789' },
  { id: 'ic2391', type: 'cluster', names: ['Omicron Velorum Cluster', 'IC 2391'], at: 'IC2391', sizeFrom: 'ocl:IC 2391' },
  { id: 'ic2602', type: 'cluster', names: ['Southern Pleiades', 'IC 2602'], at: 'IC2602', sizeFrom: 'ocl:IC 2602' },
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

/** @param {string} url */
async function get(url) {
  const response = await fetch(url, { headers: { 'User-Agent': 'target-list-builder/1.0' } })
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
  return response.text()
}

/** @param {string} catalog  a VizieR catalog number, such as "VII/9" */
const vizier = (catalog) => get(`${VIZIER}?-source=${catalog}&-out.max=unlimited&-out.all&-out.add=_RAJ2000,_DEJ2000`)

const openngc = new Map((await Promise.all(['NGC.csv', 'addendum.csv'].map(readCatalog))).flat())

/** @type {Record<string, Array<Record<string, string>>>} */
const tables = {}
// One at a time, to be easy on the server.
for (const [name, { catalog, table }] of Object.entries(CATALOGS)) {
  const reply = await vizier(catalog)
  tables[name] = parseVizier(reply, table)
  if (name === 'pn') {
    const diameters = new Map(parseVizier(reply, 'V/84/diam').map((row) => [row.PNG, row.oDiam ?? '']))
    tables[name] = tables[name].map((row) => ({ ...row, oDiam: diameters.get(row.PNG) ?? '' }))
  }
}

/** @param {string} ref  an OpenNGC name, or a catalog row such as "sh2:171" */
function entryFor(ref) {
  const [catalog = '', name] = ref.split(':')
  if (name !== undefined) return catalogRow(catalog, name, tables)
  const entry = openngc.get(ref)
  if (!entry) throw new Error(`${ref} is not in OpenNGC`)
  return entry
}

const targets = PICKS.map((pick) => {
  const { at, frame } = pick
  /** @type {CatalogEntry} */
  const entry = frame
    ? frameBox(frame.map(entryFor))
    : typeof at === 'string'
      ? entryFor(at)
      : { ra: at?.[0] ?? NaN, dec: at?.[1] ?? NaN, size: null, angleDeg: null }
  const replaced = pick.size ?? (pick.sizeFrom ? entryFor(pick.sizeFrom).size : undefined)
  const sizeArcmin = replaced ?? entry.size
  if (!sizeArcmin || Number.isNaN(entry.ra)) throw new Error(`${pick.id}: no position or size`)
  const fromTable = Boolean(replaced || frame || (typeof at === 'string' && at.includes(':')))
  /** @type {Target} */
  const target = {
    id: pick.id,
    names: pick.names,
    type: pick.type,
    ra: round(entry.ra),
    dec: round(entry.dec),
    sizeArcmin,
    sizeSource: pick.sizeSource ?? (fromTable ? 'published' : 'catalog'),
  }
  // The catalog's angle describes the catalog's outline, so drop it when the size is replaced.
  if (entry.angleDeg !== null && !replaced) target.angleDeg = entry.angleDeg
  return target
})

const pack = {
  license: 'CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/',
  credit:
    'Adapted from OpenNGC by Mattia Verga (https://github.com/mattiaverga/OpenNGC), with sizes corrected for framing. ' +
    'Other positions and sizes are from the catalogs of Sharpless (1959), Lynds (1965), van den Bergh (1966), ' +
    'Cederblad (1946), Rodgers, Campbell and Whiteoak (1960), Acker and others (1992), Dias and others (2002) and Green (2025), ' +
    'through VizieR, and from ' +
    'SIMBAD, both at CDS, Strasbourg.',
  // Who to credit: credits.js has an entry for each.
  sources: sourcesOf(PICKS),
  targets,
}
await writeFile(new URL('../src/data/targets.json', import.meta.url), `${JSON.stringify(pack, null, 1)}\n`)
console.log(`Wrote ${targets.length} targets`)
