/**
 * Read the published tables that scripts/build-targets.mjs takes positions and sizes from, so
 * that no figure is typed by hand.
 */

/** @typedef {{ ra: number, dec: number, size: [number, number] | null, angleDeg: number | null }} CatalogEntry */
/** @typedef {Record<string, string>} Row */

/**
 * The tables on VizieR, by the short name PICKS uses. `key` finds a row by the number or name the
 * catalog gives it. `diameters` are the long and short sides, turned into arcminutes by `scale`.
 * @type {Record<string, { catalog: string, table: string, key: string, diameters: string[], scale: number }>}
 */
export const CATALOGS = {
  // Sharpless 1959. One figure, the maximum diameter.
  sh2: { catalog: 'VII/20', table: 'VII/20/catalog', key: 'Sh2', diameters: ['Diam'], scale: 1 },
  // Lynds 1965, bright nebulae.
  lbn: { catalog: 'VII/9', table: 'VII/9/catalog', key: 'Seq', diameters: ['Diam1', 'Diam2'], scale: 1 },
  // van den Bergh 1966, reflection nebulae. The largest radius on the blue or red plate.
  vdb: { catalog: 'VII/21', table: 'VII/21/catalog', key: 'VdB', diameters: ['BRadMax', 'RRadMax'], scale: 2 },
  // Rodgers, Campbell and Whiteoak 1960, the southern sky.
  rcw: { catalog: 'VII/216', table: 'VII/216/rcw', key: 'RCW', diameters: ['MajAxis', 'MinAxis'], scale: 1 },
  // Acker and others 1992, planetary nebulae. Positions in one table, optical diameters in
  // arcseconds in another, joined here by the PN G number.
  pn: { catalog: 'V/84', table: 'V/84/main', key: 'Name', diameters: ['oDiam'], scale: 1 / 60 },
  // Dias and others, open clusters. One diameter.
  ocl: { catalog: 'B/ocl', table: 'B/ocl/clusters', key: 'Cluster', diameters: ['Diam'], scale: 1 },
  // Green 2025, supernova remnants.
  snr: { catalog: 'VII/297', table: 'VII/297/snrs', key: 'SNR', diameters: ['MajDiam', 'MinDiam'], scale: 1 },
}

const squeezed = (/** @type {string} */ text) => text.trim().replace(/\s+/g, ' ')

/**
 * The sources a target list is read from, by the ids the credits page knows them by.
 *
 * @param {Array<{ at?: string | [number, number], frame?: string[], sizeFrom?: string, sizeCites?: string }>} picks
 * @returns {string[]} 'openngc', a key of CATALOGS, 'simbad' or 'ced', each once
 */
export function sourcesOf(picks) {
  /** A row is written catalog:number, and anything else is an OpenNGC name. */
  const from = (/** @type {string} */ ref) => (ref.includes(':') ? ref.slice(0, ref.indexOf(':')) : 'openngc')
  const ids = picks.flatMap(({ at, frame = [], sizeFrom, sizeCites }) => [
    ...(Array.isArray(at) ? ['simbad'] : at ? [from(at)] : []),
    ...frame.map(from),
    ...(sizeFrom ? [from(sizeFrom)] : []),
    ...(sizeCites ? [sizeCites] : []),
  ])
  return [...new Set(ids)]
}

/**
 * @param {string} text  a reply from VizieR's asu-tsv
 * @param {string} table  such as "VII/9/catalog"
 * @returns {Row[]}
 */
export function parseVizier(text, table) {
  const block = text.split(/^#Name: /m).find((part) => part.split('\n')[0]?.trim() === table)
  const lines = (block ?? '').split('\n').slice(1)
  // Column names, then units, then a row of dashes, then the data up to a blank line.
  const dashes = lines.findIndex((line) => /^-+(\t-+)*\s*$/.test(line))
  const head = lines[dashes - 2]?.split('\t')
  const rows = []
  for (let i = dashes + 1; head && i < lines.length && lines[i]?.trim(); i++) {
    const cells = (lines[i] ?? '').split('\t')
    rows.push(Object.fromEntries(head.map((name, n) => [name, squeezed(cells[n] ?? '')])))
  }
  if (dashes < 2 || rows.length === 0) throw new Error(`no rows of ${table} in the reply`)
  return rows
}

/**
 * @param {string} catalog  a key of CATALOGS
 * @param {string} name  the row's number or name in that catalog
 * @param {Record<string, Row[]>} tables  the rows of each catalog
 * @returns {CatalogEntry}
 */
export function catalogRow(catalog, name, tables) {
  const about = CATALOGS[catalog]
  const found = about && tables[catalog]?.filter((row) => squeezed(row[about.key] ?? '') === name)
  const [row, another] = found ?? []
  if (!about || !row) throw new Error(`${catalog}:${name} is not in the catalog`)
  if (another) throw new Error(`${catalog}:${name} names more than one row`)
  const sides = about.diameters.map((column) => Number(row[column] || 0) * about.scale).filter((side) => side > 0)
  const round = (/** @type {number} */ side) => Number(side.toFixed(2))
  const long = round(Math.max(...sides))
  // A van den Bergh row gives a radius on each plate, not a long and a short side.
  const short = catalog === 'vdb' ? long : round(Math.min(...sides))
  return {
    ra: Number(row._RAJ2000),
    dec: Number(row._DEJ2000),
    size: sides.length ? [long, short] : null,
    angleDeg: null,
  }
}

/**
 * The box, square to north, that holds several objects. Each is taken as an ellipse, or as a
 * circle where it has no angle. Good for objects a few degrees apart, away from the poles.
 * @param {Array<CatalogEntry>} members
 * @returns {{ ra: number, dec: number, size: [number, number], angleDeg: number }}
 */
export function frameBox(members) {
  const [first] = members
  if (!first) throw new Error('a frame needs something in it')
  const shrink = Math.cos((members.reduce((sum, m) => sum + m.dec, 0) / members.length) * (Math.PI / 180))
  const edges = members.map(({ ra, dec, size, angleDeg }) => {
    if (!size) throw new Error('every member of a frame needs a size')
    const [a, b] = [size[0] / 2, (angleDeg === null ? size[0] : size[1]) / 2]
    const angle = (angleDeg ?? 0) * (Math.PI / 180)
    const halfEast = Math.hypot(a * Math.sin(angle), b * Math.cos(angle))
    const halfNorth = Math.hypot(a * Math.cos(angle), b * Math.sin(angle))
    const east = ((((ra - first.ra + 540) % 360) - 180) * shrink) * 60
    const north = (dec - first.dec) * 60
    return { west: east - halfEast, east: east + halfEast, south: north - halfNorth, north: north + halfNorth }
  })
  const west = Math.min(...edges.map((e) => e.west))
  const east = Math.max(...edges.map((e) => e.east))
  const south = Math.min(...edges.map((e) => e.south))
  const north = Math.max(...edges.map((e) => e.north))
  const width = Number((east - west).toFixed(1))
  const height = Number((north - south).toFixed(1))
  return {
    ra: (first.ra + (west + east) / 2 / 60 / shrink + 360) % 360,
    dec: first.dec + (south + north) / 2 / 60,
    size: height >= width ? [height, width] : [width, height],
    angleDeg: height >= width ? 0 : 90,
  }
}
