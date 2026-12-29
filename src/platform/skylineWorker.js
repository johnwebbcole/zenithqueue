/** Looks for the skyline away from the screen's thread, so that a slow phone still answers a tap. */
import { findSkyline } from '../core/skyline.js'

addEventListener('message', ({ data }) => postMessage(findSkyline(data)))
