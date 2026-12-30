/**
 * Records a trace on this device: the camera's video, and a log of everything the trace was given.
 * Nothing here saves or sends it (D-40).
 */
import { isFull, logEvent, recordingNames, startLog, writeRecording } from '../core/traceRecording.js'

/** @typedef {import('../core/traceSession.js').TraceSession} TraceSession */
/** @typedef {import('../core/traceSession.js').TraceEvent} TraceEvent */
/** @typedef {{ files: File[], ran: number, bytes: number, noVideo: boolean, full: boolean }} Recorded  the log comes first */
/** One stretch of video. @typedef {{ recorder: MediaRecorder, chunks: Blob[], from: number, to: number, stopped: Promise<void>, width?: number, height?: number }} Piece */
/**
 * @typedef {object} TraceRecorder
 * @property {(event: TraceEvent, was: TraceSession, now: TraceSession) => void} event
 * @property {(stream: MediaStream | null) => void} camera  the camera's picture, or null just before it
 *   stops
 * @property {(canvas: HTMLCanvasElement, t: number) => void} picture  what the skyline is about to be
 *   looked for in, and its frame's time
 * @property {() => Promise<Recorded>} finish  ends it, if it hasn't
 * @property {() => void} drop
 */

/** The one that plays on most phones and computers comes first. An MP4 can hold others that don't. */
const TYPES = [
  { type: 'video/mp4;codecs=avc1.42E01E', ending: 'mp4' },
  { type: 'video/mp4', ending: 'mp4' },
  { type: 'video/webm', ending: 'webm' },
]
const BITS_PER_SECOND = 2_500_000
/** How often video is handed over, in milliseconds, so that its size is known. */
const CHUNK_MS = 1000
/** How often a small picture is kept, in milliseconds. */
const PICTURE_MS = 500
/** How long to wait for the end of a video, in milliseconds. */
const STOP_MS = 3000

/** @param {Blob} blob */
async function toBase64(blob) {
  let text = ''
  for (const byte of new Uint8Array(await blob.arrayBuffer())) text += String.fromCharCode(byte)
  return btoa(text)
}

/**
 * @param {object} options
 * @param {number} options.declination
 * @param {string} [options.app]  the app's version
 * @param {(what: 'full' | 'no-video') => void} [options.onchange]
 * @param {() => number} [options.now]  the clock the readings use
 * @param {Date} [options.date]
 * @param {typeof MediaRecorder | null} [options.Recorder]  null or missing where the browser has none
 * @returns {TraceRecorder} none of whose calls throw, so that the trace goes on whatever happens
 */
export function recordTrace({
  declination,
  app = '',
  onchange,
  now = () => performance.now(),
  date = new Date(),
  Recorder = globalThis.MediaRecorder,
}) {
  const log = startLog({ app, browser: globalThis.navigator?.userAgent ?? '', date, clock: now(), declination })
  const format = Recorder ? TYPES.find(({ type }) => Recorder.isTypeSupported(type)) : undefined
  /** @type {Piece[]} */
  const pieces = []
  /** @type {{ t: number, width: number, height: number, blob: Blob }[]} */
  const pictures = []
  /** The piece being recorded. @type {Piece | null} */
  let current = null
  let bytes = 0
  let noVideo = false
  let lastPicture = -Infinity

  function lose() {
    if (!noVideo) onchange?.('no-video')
    noVideo = true
  }

  function stopVideo() {
    const piece = current
    current = null
    if (!piece) return
    piece.to = now()
    try {
      if (piece.recorder.state !== 'inactive') piece.recorder.stop()
    } catch {
      lose()
    }
  }

  /** @param {number} more */
  function grow(more) {
    bytes += more
    if (log.ended || !isFull(log, bytes)) return
    log.ended = 'full'
    stopVideo()
    onchange?.('full')
  }

  /** @param {MediaStream} stream */
  function startVideo(stream) {
    if (!Recorder || !format) return lose()
    try {
      const recorder = new Recorder(stream, { mimeType: format.type, videoBitsPerSecond: BITS_PER_SECOND })
      /** @type {Blob[]} */
      const chunks = []
      const stopped = new Promise((/** @type {(done: void) => void} */ done) => recorder.addEventListener('stop', () => done()))
      const { width, height } = stream.getVideoTracks()[0]?.getSettings() ?? {}
      /** @type {Piece} */
      const piece = { recorder, chunks, from: now(), to: now(), stopped, width, height }
      recorder.addEventListener('dataavailable', ({ data }) => {
        if (!data.size) return
        chunks.push(data)
        grow(data.size)
      })
      recorder.addEventListener('error', () => {
        if (current === piece) stopVideo()
        lose()
      })
      recorder.start(CHUNK_MS)
      pieces.push(piece)
      current = piece
    } catch {
      lose()
    }
  }

  return {
    event(event, was, session) {
      if (log.ended) return
      logEvent(log, now(), event, was, session)
      if (log.ended) stopVideo()
      else grow(0)
    },
    camera(stream) {
      stopVideo()
      if (stream && !log.ended) startVideo(stream)
    },
    picture(canvas, t) {
      if (log.ended || t - lastPicture < PICTURE_MS) return
      lastPicture = t
      const { width, height } = canvas
      canvas.toBlob((blob) => {
        if (!blob) return
        pictures.push({ t, width, height, blob })
        grow(blob.size)
      })
    },
    async finish() {
      log.ended ||= 'left'
      stopVideo()
      const late = new Promise((done) => setTimeout(done, STOP_MS))
      await Promise.race([Promise.all(pieces.map(({ stopped }) => stopped)), late])
      const kept = pieces.filter(({ chunks }) => chunks.length)
      const names = recordingNames(date, kept.map(() => format?.ending ?? ''))
      const videos = kept.map(({ chunks }, i) => new File(chunks, names.videos[i] ?? '', { type: format?.type.split(';')[0] }))
      log.video = kept.map(({ from, to, width, height }, i) => ({ file: names.videos[i] ?? '', from, to, width, height }))
      log.pictures = await Promise.all(
        pictures.map(async ({ blob, ...about }) => ({ ...about, png: await toBase64(blob) })),
      )
      const files = [new File([writeRecording(log)], names.log, { type: 'application/json' }), ...videos]
      return {
        files,
        ran: log.ran,
        bytes: files.reduce((sum, { size }) => sum + size, 0),
        noVideo: noVideo || !videos.length,
        full: log.ended === 'full',
      }
    },
    drop() {
      log.ended ||= 'left'
      stopVideo()
      pieces.length = pictures.length = log.events.length = 0
    },
  }
}
