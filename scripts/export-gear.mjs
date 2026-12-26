/**
 * Print the example gear as JSON for the preview maker, so tools/previews never holds its own copy
 * of a frame size or filter.
 */
import { fileURLToPath } from 'node:url'
import { frameArcmin, wheelOf } from '../src/core/gear.js'
import { HB_PER_HA } from '../src/core/score.js'
import { FILTERS, RIGS } from '../src/data/gear.js'

/** @typedef {{ id: string, frameArcmin: [number, number], filters: import('../src/core/gear.js').Filter[] }} ExportedRig */

/** @returns {{ hbPerHa: number, rigs: ExportedRig[] }} */
export function exportGear() {
  return {
    hbPerHa: HB_PER_HA,
    rigs: RIGS.map((rig) => ({
      id: rig.id,
      frameArcmin: frameArcmin(rig),
      filters: wheelOf(rig, FILTERS),
    })),
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(exportGear(), null, 1))
