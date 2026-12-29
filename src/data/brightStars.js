/**
 * The brightest stars, to check a traced tree line's north on (D-46). Built in, so it works offline.
 *
 * From the IAU Catalog of Star Names, version of 2022-04-04, by the IAU Working Group on Star Names,
 * under CC BY 4.0: https://creativecommons.org/licenses/by/4.0/. Changed: 21 stars were chosen, and
 * positions rounded to 0.001°. Positions are for the year 2000. None of these has moved 0.05° since,
 * so their motion is left out.
 */

/** @typedef {{ id: string, name: string, ra: number, dec: number, mag: number }} BrightStar  degrees, J2000 */

/** The catalog's id in credits.js. */
export const STAR_SOURCE = 'iau-star-names'

/**
 * Brightest first. For a double star, the magnitude is of the one named, as in the catalog.
 * @type {BrightStar[]}
 */
export const BRIGHT_STARS = [
  { id: 'sirius', name: 'Sirius', ra: 101.287, dec: -16.716, mag: -1.45 },
  { id: 'canopus', name: 'Canopus', ra: 95.988, dec: -52.696, mag: -0.62 },
  { id: 'arcturus', name: 'Arcturus', ra: 213.915, dec: 19.182, mag: -0.05 },
  { id: 'rigil-kentaurus', name: 'Rigil Kentaurus', ra: 219.902, dec: -60.834, mag: -0.01 },
  { id: 'vega', name: 'Vega', ra: 279.235, dec: 38.784, mag: 0.03 },
  { id: 'capella', name: 'Capella', ra: 79.172, dec: 45.998, mag: 0.08 },
  { id: 'rigel', name: 'Rigel', ra: 78.634, dec: -8.202, mag: 0.18 },
  { id: 'procyon', name: 'Procyon', ra: 114.825, dec: 5.225, mag: 0.4 },
  { id: 'achernar', name: 'Achernar', ra: 24.429, dec: -57.237, mag: 0.45 },
  { id: 'betelgeuse', name: 'Betelgeuse', ra: 88.793, dec: 7.407, mag: 0.45 },
  { id: 'hadar', name: 'Hadar', ra: 210.956, dec: -60.373, mag: 0.61 },
  { id: 'altair', name: 'Altair', ra: 297.696, dec: 8.868, mag: 0.76 },
  { id: 'aldebaran', name: 'Aldebaran', ra: 68.98, dec: 16.509, mag: 0.87 },
  { id: 'spica', name: 'Spica', ra: 201.298, dec: -11.161, mag: 0.98 },
  { id: 'antares', name: 'Antares', ra: 247.352, dec: -26.432, mag: 1.06 },
  { id: 'pollux', name: 'Pollux', ra: 116.329, dec: 28.026, mag: 1.16 },
  { id: 'fomalhaut', name: 'Fomalhaut', ra: 344.413, dec: -29.622, mag: 1.17 },
  { id: 'deneb', name: 'Deneb', ra: 310.358, dec: 45.28, mag: 1.25 },
  { id: 'mimosa', name: 'Mimosa', ra: 191.93, dec: -59.689, mag: 1.25 },
  { id: 'acrux', name: 'Acrux', ra: 186.65, dec: -63.099, mag: 1.33 },
  { id: 'regulus', name: 'Regulus', ra: 152.093, dec: 11.967, mag: 1.36 },
]
