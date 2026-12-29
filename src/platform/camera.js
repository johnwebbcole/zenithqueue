/**
 * The phone's rear camera. Its picture is shown, and read a small frame at a time to look for the
 * skyline. Nothing here saves or sends one (D-40).
 */

/** @typedef {Pick<HTMLVideoElement, 'srcObject' | 'muted' | 'playsInline' | 'play'>} Screen */
/** @typedef {{ getUserMedia?: (ask: MediaStreamConstraints) => Promise<MediaStream> }} Cameras */

/** @type {Record<string, string>} by the name of the browser's error */
const WHY = {
  NotAllowedError: 'The camera was not allowed. Allow it for this site in the browser’s settings, then try again.',
  NotFoundError: 'This device has no camera the app can use.',
  NotReadableError: 'The camera is there but would not start. Another app may be using it.',
}

/**
 * Show the rear camera in a video element. The browser may ask the person first. The answer can come
 * after the screen was left, so whoever called must still call `stop` then.
 * @param {Screen} video
 * @param {Cameras} [media]  missing where the page isn't secure
 * @returns {Promise<{ stop: () => void }>}
 * @throws {Error} saying in plain words why it didn't start, with the browser's own error as `cause`
 */
export async function startCamera(video, media = navigator.mediaDevices) {
  if (!media?.getUserMedia) {
    throw new Error('The camera works only on a secure page. Open the app at its https address.')
  }
  /** @type {MediaStream | undefined} */
  let stream
  const stop = () => {
    for (const track of stream?.getTracks() ?? []) track.stop()
    if (stream && video.srcObject === stream) video.srcObject = null
  }
  try {
    stream = await media.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } })
    // Without these an iPhone won't start a video by itself, or fills the screen with it.
    video.muted = true
    video.playsInline = true
    video.srcObject = stream
    await video.play()
  } catch (cause) {
    stop()
    const name = cause instanceof Error || cause instanceof DOMException ? cause.name : ''
    throw new Error(WHY[name] ?? 'The camera would not start.', { cause })
  }
  return { stop }
}

/** @typedef {Pick<HTMLVideoElement, 'videoWidth' | 'videoHeight'> & { requestVideoFrameCallback?: (done: () => void) => number }} Pictures */

/** With no word of a new picture for this long, in milliseconds, the one on show is used. */
const NO_WORD_MS = 500

/**
 * Wait for the camera's next picture, so that each is read as soon as it is there.
 * @param {Pictures} video
 * @returns {Promise<void>}
 */
export function nextPicture(video) {
  return new Promise((resolve) => {
    const late = setTimeout(resolve, NO_WORD_MS)
    const done = () => {
      clearTimeout(late)
      resolve()
    }
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(done)
    else requestAnimationFrame(done)
  })
}

/**
 * Read what the camera shows now, made small. It is the whole frame, whatever the page crops.
 * @param {Pictures} video
 * @param {HTMLCanvasElement} canvas  one that isn't on the page, used again for each frame
 * @param {number} [longSide]  in pixels
 * @returns {ImageData | null} null before the first frame
 */
export function readFrame(video, canvas, longSide = 160) {
  const { videoWidth, videoHeight } = video
  if (!videoWidth || !videoHeight) return null
  const scale = longSide / Math.max(videoWidth, videoHeight)
  const [width, height] = [Math.round(videoWidth * scale), Math.round(videoHeight * scale)]
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  // Shrunk by a plain skip of pixels, thin branches would come and go.
  context.imageSmoothingQuality = 'medium'
  context.drawImage(/** @type {HTMLVideoElement} */ (video), 0, 0, width, height)
  return context.getImageData(0, 0, width, height)
}
