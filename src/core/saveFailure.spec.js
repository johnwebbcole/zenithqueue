import { describe, expect, it } from 'vitest'
import { failureOf, NotStored } from './saveFailure.js'

describe('why a save failed', () => {
  it.each([
    ['a fetch with no connection', new TypeError('Failed to fetch')],
    ['a file that didn’t arrive whole', new Error('a.webp didn’t arrive whole')],
    ['nothing thrown', undefined],
  ])('is the connection for %s', (_, error) => {
    expect(failureOf(error)).toBe('connection')
  })
  it('is no room when storing runs out of it', () => {
    expect(failureOf(new NotStored(new DOMException('', 'QuotaExceededError')))).toBe('full')
  })
  it.each([
    ['WebKit refusing a write', new DOMException('Error preparing Blob/File data', 'UnknownError')],
    ['storage switched off', new DOMException('', 'InvalidStateError')],
    ['a transaction aborted with no error', null],
  ])('is refused storage for %s', (_, cause) => {
    expect(failureOf(new NotStored(cause))).toBe('refused')
  })
})
