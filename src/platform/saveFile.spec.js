import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { saveFile, shareFiles } from './saveFile.js'

const file = new File(['0,12\n'], 'Made up.hzn', { type: 'text/plain' })

/**
 * Stand in for the browser.
 * @param {{ touch: boolean, share?: () => Promise<void>, canShare?: boolean }} device
 */
function browser({ touch, share = async () => {}, canShare = true }) {
  const link = { href: '', download: '', click: vi.fn() }
  const shared = vi.fn(share)
  vi.stubGlobal('matchMedia', (/** @type {string} */ query) => ({ matches: touch && query === '(pointer: coarse)' }))
  vi.stubGlobal('navigator', { canShare: () => canShare, share: shared })
  vi.stubGlobal('document', { createElement: () => link })
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:made-up')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  return { link, shared }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('handing a file to the person', () => {
  test('a touch screen that can share gets the share sheet', async () => {
    const { link, shared } = browser({ touch: true })
    expect(await saveFile(file)).toBe(true)
    expect(shared).toHaveBeenCalledWith({ files: [file] })
    expect(link.click).not.toHaveBeenCalled()
  })

  test('backing out of the share sheet downloads nothing', async () => {
    const { link } = browser({
      touch: true,
      share: () => Promise.reject(new DOMException('Share canceled', 'AbortError')),
    })
    expect(await saveFile(file)).toBe(false)
    expect(link.click).not.toHaveBeenCalled()
  })

  test.each([
    ['a computer', { touch: false }],
    ['a phone that can’t share the file', { touch: true, canShare: false }],
    [
      'a share that is refused',
      { touch: true, share: () => Promise.reject(new DOMException('No', 'NotAllowedError')) },
    ],
  ])('downloads on %s', async (_, device) => {
    const { link } = browser(device)
    expect(await saveFile(file)).toBe(true)
    expect(link.click).toHaveBeenCalledOnce()
    expect(link.download).toBe('Made up.hzn')
    vi.runAllTimers()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:made-up')
  })
})

describe('sharing several files at once', () => {
  const files = [file, new File(['made up'], 'Made up.mp4', { type: 'video/mp4' })]
  const refuse = (/** @type {string} */ name) => () => Promise.reject(new DOMException('No', name))

  test.each([
    ['shared', { touch: true }],
    ['backed-out', { touch: true, share: refuse('AbortError') }],
    ['refused', { touch: true, share: refuse('NotAllowedError') }],
    ['refused', { touch: true, canShare: false }],
    ['refused', { touch: false }],
  ])('says %s, and downloads nothing by itself', async (answer, device) => {
    const { link } = browser(device)
    expect(await shareFiles(files)).toBe(answer)
    expect(link.click).not.toHaveBeenCalled()
  })
})
