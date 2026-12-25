import pack from './targets.json' with { type: 'json' }

/** The target list, built by scripts/build-targets.mjs. Shared under CC BY-SA 4.0. */
export const TARGETS = /** @type {import('../core/target.js').Target[]} */ (pack.targets)
