/** What uses a scope or a filter, said before it is removed. */
import { wheelFilter } from './progress.js'
import { bestFilter } from './score.js'

/** @typedef {import('./gear.js').Filter} Filter */

const count = (/** @type {number} */ n, /** @type {string} */ word) => `${n} ${word}${n === 1 ? '' : 's'}`

/**
 * @param {Pick<import('./settings.js').Settings, 'angles'>} settings
 * @param {import('./settings.js').DatedChoice[]} choices  the scope chosen for each night lately
 * @param {string} rigId
 * @returns {string[]} a sentence for each use, none when nothing uses it
 */
export function rigUses({ angles = {} }, choices, rigId) {
  const uses = []
  const nights = choices.filter((choice) => choice.rigId === rigId).length
  if (nights) uses.push(`It is the scope chosen for ${count(nights, 'night')}, which will need another.`)
  const saved = Object.keys(angles).filter((key) => key.startsWith(`${rigId}:`)).length
  if (saved === 1) uses.push('The camera angle saved for it goes unused.')
  else if (saved) uses.push(`The camera angles saved for it, ${saved} of them, go unused.`)
  return uses
}

/**
 * @param {{
 *   id: string,
 *   filters: Filter[],
 *   targets: import('./target.js').Target[],
 *   imported?: import('./progress.js').Imported | null,
 * }} options  `filters` is the wheel, with the one to remove still in it
 * @returns {string[]} a sentence for each use, none when nothing uses it
 */
export function filterUses({ id, filters, targets, imported }) {
  const without = filters.filter((filter) => filter.id !== id)
  const picked = targets.filter((target) => bestFilter(target, filters)?.id === id)
  const stranded = picked.filter((target) => !bestFilter(target, without)).length
  const uses = []
  if (picked.length) uses.push(`It is the filter picked for ${count(picked.length, 'target')}.`)
  if (stranded) {
    uses.push(
      stranded === picked.length
        ? `${stranded === 1 ? 'It' : 'All'} of them would have no filter that suits them, and drop off the lists and plans.`
        : `${stranded} of them would have no filter that suits them, and drop off the lists and plans.`,
    )
  } else if (picked.length) uses.push('Lists and plans will use another for them.')
  const collected = Object.values(imported?.targets ?? {}).filter((byFilter) =>
    Object.keys(byFilter).some((key) => wheelFilter(key, filters)?.id === id),
  ).length
  if (collected) {
    uses.push(`Collected hours on ${count(collected, 'target')} are listed under it. They still count.`)
  }
  return uses
}
