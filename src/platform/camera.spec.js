import { describe, expect, test, vi } from 'vitest'
import { nextPicture, readFrame, startCamera } from './camera.js'

/** A video element and a camera, as far as this uses them. */
function fakes() {
  const tracks = [{ stop: vi.fn() }, { stop: vi.fn() }]
  const stream = /** @type {MediaStream} */ (/** @type {unknown} */ ({ getTracks: () => tracks }))
  const video = {
    srcObject: /** @type {MediaProvider | null} */ (null),
    muted: false,
    playsInline: false,
    play: vi.fn(async () => {}),
  }
  const getUserMedia = vi.fn(async (/** @type {MediaStreamConstraints} */ _) => stream)
  return { tracks, stream, video, getUserMedia, media: { getUserMedia } }
}

/** What a browser rejects with. */
const failure = (/** @type {string} */ name) => Object.assign(new Error('Technical words'), { name })

test('asks for the rear camera and no sound, and plays it in place', async () => {
  const { video, media, getUserMedia, stream } = fakes()
  await startCamera(video, media)
  expect(getUserMedia.mock.calls).toEqual([[{ audio: false, video: { facingMode: { ideal: 'environment' } } }]])
  expect(video.srcObject).toBe(stream)
  expect(video.play).toHaveBeenCalledOnce()
  // Without these an iPhone won't play it, or plays it full screen.
  expect(video).toMatchObject({ muted: true, playsInline: true })
})

test('stop stops every track and lets go of the picture', async () => {
  const { video, media, tracks } = fakes()
  const { stop } = await startCamera(video, media)
  expect(tracks.some((track) => track.stop.mock.calls.length)).toBe(false)
  stop()
  for (const track of tracks) expect(track.stop).toHaveBeenCalledOnce()
  expect(video.srcObject).toBeNull()
})

test('stop leaves alone a picture started since', async () => {
  const { video, media } = fakes()
  const { stop } = await startCamera(video, media)
  const newer = fakes().stream
  video.srcObject = newer
  stop()
  expect(video.srcObject).toBe(newer)
})

test('each cause of failure has its own plain words, and keeps the browser’s', async () => {
  const names = ['NotAllowedError', 'NotFoundError', 'NotReadableError', 'SomethingElse']
  const messages = await Promise.all(
    names.map(async (name) => {
      const cause = failure(name)
      const error = await startCamera(fakes().video, { getUserMedia: async () => Promise.reject(cause) }).catch((e) => e)
      expect(error).toBeInstanceOf(Error)
      expect(error.cause).toBe(cause)
      return error.message
    }),
  )
  expect(messages).toEqual([
    expect.stringContaining('not allowed'),
    expect.stringContaining('no camera'),
    expect.stringContaining('Another app may be using it'),
    'The camera would not start.',
  ])
})

test('a page with no camera access at all is not a secure one', async () => {
  await expect(startCamera(fakes().video, undefined)).rejects.toThrow('https')
  await expect(startCamera(fakes().video, {})).rejects.toThrow('https')
})

test('a picture that won’t play turns the camera off again', async () => {
  const { video, media, tracks } = fakes()
  video.play.mockRejectedValue(failure('AbortError'))
  await expect(startCamera(video, media)).rejects.toThrow('The camera would not start.')
  for (const track of tracks) expect(track.stop).toHaveBeenCalledOnce()
  expect(video.srcObject).toBeNull()
})

describe('reading a frame', () => {
  /** A canvas that notes what was drawn on it. */
  function paper() {
    const context = {
      imageSmoothingQuality: 'low',
      drawImage: vi.fn(),
      getImageData: vi.fn((_x, _y, width, height) => ({ data: new Uint8ClampedArray(width * height * 4), width, height })),
    }
    const canvas = { width: 0, height: 0, getContext: vi.fn(() => context) }
    return { context, canvas: /** @type {HTMLCanvasElement} */ (/** @type {unknown} */ (canvas)) }
  }

  test.each([
    { videoWidth: 480, videoHeight: 640, width: 120, height: 160 },
    { videoWidth: 1920, videoHeight: 1080, width: 160, height: 90 },
  ])('takes the whole $videoWidth × $videoHeight picture, 160 on its long side', ({ videoWidth, videoHeight, width, height }) => {
    const { context, canvas } = paper()
    const video = { videoWidth, videoHeight }
    expect(readFrame(video, canvas)).toMatchObject({ width, height })
    expect(context.drawImage).toHaveBeenCalledExactlyOnceWith(video, 0, 0, width, height)
    expect(canvas.getContext).toHaveBeenCalledWith('2d', { willReadFrequently: true })
  })

  test('has nothing before the first picture', () => {
    const { context, canvas } = paper()
    expect(readFrame({ videoWidth: 0, videoHeight: 0 }, canvas)).toBeNull()
    expect(context.drawImage).not.toHaveBeenCalled()
  })

  test('waits for the next picture, but not for ever', async () => {
    vi.useFakeTimers()
    try {
      const size = { videoWidth: 4, videoHeight: 4 }
      let told = () => {}
      const seen = vi.fn()
      const next = nextPicture({ ...size, requestVideoFrameCallback: (done) => ((told = done), 1) }).then(seen)
      await vi.advanceTimersByTimeAsync(100)
      expect(seen).not.toHaveBeenCalled()
      told()
      await next
      expect(seen).toHaveBeenCalledOnce()
      const silent = nextPicture({ ...size, requestVideoFrameCallback: () => 1 })
      await vi.advanceTimersByTimeAsync(600)
      await silent
    } finally {
      vi.useRealTimers()
    }
  })
})
