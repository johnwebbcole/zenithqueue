/** @typedef {import('../core/gear.js').Rig} Rig */
/** @typedef {import('../core/gear.js').Filter} Filter */

const ASI2600MC = { name: 'ASI2600MC Pro', wPx: 6248, hPx: 4176, pixelUm: 3.76 }

/** @type {Filter[]} in filter wheel order */
export const FILTERS = [
  { id: 'l-pro', name: 'Optolong L-Pro', passes: ['broadband'] },
  { id: 'l-ultimate', name: 'Optolong L-Ultimate', passes: ['ha', 'oiii'] },
  { id: 'askar-d2', name: 'Askar ColourMagic D2', passes: ['sii', 'oiii'] },
  { id: 'hb-sii', name: 'Hb/SII', passes: ['hb', 'sii'] },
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
  },
  {
    id: 'f4',
    name: 'FLT 91 + 0.8x',
    focalMm: 432,
    apertureMm: 91,
    sensor: ASI2600MC,
    filters: wheel,
    minAltDeg: 30,
  },
]
