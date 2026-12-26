/** @typedef {'emission' | 'planetary' | 'snr' | 'reflection' | 'galaxy' | 'cluster'} TargetType */
/**
 * Where a size came from: the catalog, another published figure, or an estimate still to be checked.
 * @typedef {'catalog' | 'published' | 'estimated'} SizeSource
 */
/**
 * @typedef {object} Target
 * @property {string} id
 * @property {string[]} names  the everyday name first
 * @property {TargetType} type
 * @property {number} ra  degrees, J2000
 * @property {number} dec  degrees, J2000
 * @property {[number, number]} sizeArcmin  long side, short side
 * @property {SizeSource} sizeSource
 * @property {{ ha?: number, oiii?: number, sii?: number }} [signal]  brightness in each line, 0 to 1
 * @property {number} [angleDeg]  long side's angle, north through east
 */
export {}
