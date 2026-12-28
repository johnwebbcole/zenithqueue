import { describe, expect, it, vi } from 'vitest'
import { askToKeep, isKept } from './persist.js'

/** @param {() => Promise<boolean>} answer */
const nav = (answer) => ({ storage: { persist: vi.fn(answer), persisted: vi.fn(answer) } })

describe.each([
  ['asking the browser to keep the data', askToKeep],
  ['looking whether it will', isKept],
])('%s', (_, call) => {
  it.each([{}, { storage: {} }])('says nothing where the call is missing (%j)', async (without) => {
    expect(await call(without)).toBeNull()
  })
  it.each([true, false])('passes on the answer %s', async (answer) => {
    expect(await call(nav(async () => answer))).toBe(answer)
  })
  it('says nothing when the call throws', async () => {
    expect(await call(nav(async () => Promise.reject(new Error('no'))))).toBeNull()
  })
})

it('looking doesn’t ask, which some browsers put to the person', async () => {
  const browser = nav(async () => false)
  await isKept(browser)
  expect(browser.storage.persist).not.toHaveBeenCalled()
})
