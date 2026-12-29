/**
 * The ASIAIR's Share format, which its Import reads back (D-30). Nothing else knows it, so a change
 * of format is a change here. ZWO didn't make or endorse this (D-35).
 *
 * Names and J2000 positions are all that survive a paste. The app's own rows end after DEC, though
 * its header names an angle. Lines end with LF.
 */

/** @typedef {import('./target.js').Target} Target */

const HEADER = 'Name,RA,DEC,Angle'
const DAY_SECONDS = 24 * 3600

const two = (/** @type {number} */ n) => String(n).padStart(2, '0')

/** @returns {[number, number, number]} whole units, minutes and seconds */
const sixties = (/** @type {number} */ seconds) => [
  Math.floor(seconds / 3600),
  Math.floor(seconds / 60) % 60,
  seconds % 60,
]

/** @param {number} degrees  right ascension */
function formatRa(degrees) {
  // Rounding before splitting carries 59.6 seconds into the next minute.
  const seconds = Math.round(degrees * 240)
  const [h, m, s] = sixties(((seconds % DAY_SECONDS) + DAY_SECONDS) % DAY_SECONDS)
  return `${two(h)}h ${two(m)}m ${two(s)}s`
}

/** @param {number} degrees  declination */
function formatDec(degrees) {
  const seconds = Math.round(Math.abs(degrees) * 3600)
  const [d, m, s] = sixties(seconds)
  // The sign comes from the number itself, since −0° 30′ has no negative whole degrees.
  const sign = degrees < 0 && seconds > 0 ? '-' : '+'
  return `${sign}${two(d)}° ${two(m)}′ ${two(s)}″`
}

/**
 * @param {Pick<Target, 'ra' | 'dec'>} target
 * @returns {{ ra: string, dec: string }} its J2000 position, written as the ASIAIR writes it
 */
export const positionOf = ({ ra, dec }) => ({ ra: formatRa(ra), dec: formatDec(dec) })

/** A comma or a line break would split the row. */
const plainName = (/** @type {Target} */ target) =>
  target.names[0]?.replace(/[,\s]+/g, ' ').replace(/’/g, "'").trim() || target.id

/**
 * @param {{ targetId: string }[]} blocks  in the order to be shot
 * @param {Target[]} targets
 * @returns {string} the text to paste into an ASIAIR plan, a row for each block
 */
export function toAsiairPlan(blocks, targets) {
  const rows = blocks.flatMap(({ targetId }) => {
    const target = targets.find(({ id }) => id === targetId)
    if (!target) return []
    const { ra, dec } = positionOf(target)
    return [`${plainName(target)},${ra},${dec}`]
  })
  return [HEADER, ...rows].join('\n')
}

/**
 * @param {Target} target
 * @returns {string} its position in plain words, to type by hand if pasting ever stops working
 */
export function toCoordinates(target) {
  const { ra, dec } = positionOf(target)
  return `${plainName(target)}: RA ${ra}, Dec ${dec} (J2000)`
}
