/** Why saving on this device failed, so that the person is told what to do about it. */

/** @typedef {'connection' | 'full' | 'refused'} Failure */

/** A failure from this device's storage, as opposed to the network. */
export class NotStored extends Error {
  /** @param {unknown} cause  what the storage threw */
  constructor(cause) {
    super('Not stored on this device', { cause })
  }
}

/**
 * @param {unknown} error
 * @returns {Failure} `full` with no room left, `refused` when the browser won't store it for any
 * other reason, and `connection` for anything that didn't come from the storage
 */
export function failureOf(error) {
  if (!(error instanceof NotStored)) return 'connection'
  return /** @type {any} */ (error.cause)?.name === 'QuotaExceededError' ? 'full' : 'refused'
}
