/** @typedef {import('../core/gear.js').Rig} Rig */
/** @typedef {import('../core/gear.js').Filter} Filter */

const ASI2600MC = { name: 'ASI2600MC Pro', wPx: 6248, hPx: 4176, pixelUm: 3.76 }

/** @type {Filter[]} in filter wheel order. An empty `passes` blocks all light. */
export const FILTERS = [
  { id: 'dark', name: 'Dark filter', passes: [] },
  { id: 'l-pro', name: 'Optolong L-Pro', passes: ['broadband'] },
  { id: 'l-extreme', name: 'Optolong L-eXtreme', passes: ['ha', 'oiii'] },
  { id: 'antlia-hb-sii', name: 'Antlia ALP-T 5 nm SII & Hb', passes: ['hb', 'sii'] },
  { id: 'askar-d2', name: 'Askar ColourMagic D2', passes: ['sii', 'oiii'] },
]

const wheel = FILTERS.map((filter) => filter.id)

/** @type {Rig[]} */
export const RIGS = [
  {
    id: 'f10',
    name: 'EdgeHD 8',
    focalMm: 2032,
    apertureMm: 203,
    sensor: ASI2600MC,
    filters: wheel,
    minAltDeg: 30,
    refocusEveryC: 2,
    refocusMin: 3,
  },
  {
    id: 'f4',
    name: 'FLT 91 + 0.8x',
    focalMm: 432,
    apertureMm: 91,
    sensor: ASI2600MC,
    filters: wheel,
    minAltDeg: 30,
    refocusEveryC: 2,
    refocusMin: 3,
  },
]
