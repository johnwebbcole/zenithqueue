/**
 * Split an address such as `#targets/m1` into the screen and what it shows.
 * @param {string} hash  with or without its #
 * @returns {{ screen: string, id: string }} id is '' when the address names only a screen
 */
export function parseHash(hash) {
  const [screen = '', ...rest] = hash.replace(/^#/, '').split('/')
  return { screen, id: rest.join('/') }
}
