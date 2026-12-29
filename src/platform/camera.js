/** The phone's rear camera. Its picture is only shown: nothing here reads, saves or sends it (D-40). */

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
