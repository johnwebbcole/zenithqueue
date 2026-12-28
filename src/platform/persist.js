/**
 * Ask the browser to keep what is saved here. Without its agreement it can clear it, as Safari does
 * after seven days without a visit to a site that isn't on the home screen.
 */

/**
 * @typedef {object} Keeper  the part of `navigator` used here
 * @property {{ persist?: () => Promise<boolean>, persisted?: () => Promise<boolean> }} [storage]
 */

/**
 * @param {Keeper} nav
 * @param {'persist' | 'persisted'} call
 * @returns {Promise<boolean | null>}
 */
async function answer(nav, call) {
  try {
    return (await nav.storage?.[call]?.()) ?? null
  } catch {
    return null
  }
}

/**
 * Some browsers put this to the person.
 * @param {Keeper} [nav]
 * @returns {Promise<boolean | null>} whether it agreed, or null where it can't be asked
 */
export const askToKeep = (nav = navigator) => answer(nav, 'persist')

/**
 * @param {Keeper} [nav]
 * @returns {Promise<boolean | null>} whether it has agreed already, or null where it can't say
 */
export const isKept = (nav = navigator) => answer(nav, 'persisted')
