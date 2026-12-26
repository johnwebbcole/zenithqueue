/** Fetching the preview images one by one, so that whatever arrives is kept. */

/**
 * @typedef {object} DownloadOptions
 * @property {(name: string) => Promise<Blob>} fetchFile
 * @property {(name: string, blob: Blob) => Promise<void>} put
 * @property {(name: string, blob: Blob) => void} [onfile]  after each one is saved
 * @property {number} [parallel]  how many to fetch at once
 */

/**
 * @param {import('./pack.js').PackFile[]} files
 * @param {DownloadOptions} options
 * @returns {Promise<void>} once every file is saved
 * @throws the first failure, after the fetches already started have finished. No more are started.
 */
export async function downloadFiles(files, { fetchFile, put, onfile, parallel = 4 }) {
  let next = 0
  /** @type {{ error: unknown } | undefined} */
  let failure
  const work = async () => {
    while (!failure && next < files.length) {
      const [name, bytes] = /** @type {import('./pack.js').PackFile} */ (files[next++])
      try {
        const blob = await fetchFile(name)
        // A server without the file may answer with a page, and a dropped connection with part of it.
        if (!blob.type.startsWith('image/') || (bytes !== undefined && blob.size !== bytes)) {
          throw new Error(`${name} didn't arrive whole`)
        }
        await put(name, blob)
        onfile?.(name, blob)
      } catch (error) {
        failure ??= { error }
      }
    }
  }
  await Promise.all(Array.from({ length: parallel }, work))
  if (failure) throw failure.error
}
