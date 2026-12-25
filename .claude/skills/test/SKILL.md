---
name: test
description: Use when asked to run ZenithQueue's tests or checks, when a step needs the tests to be green, or when npm test, the type check or the build fails.
---

# Run the checks

| Scope | Command | When |
| --- | --- | --- |
| One file | `npx vitest run <file>` | While building |
| Full | `npm test` (strict type check, then every spec) | Before every commit |
| Release | `npm test && npm run build` | Before a pull request |

The output is short, so run them directly and read all of it. Don't pipe it through `tail` or `head`: a cut-off failure looks like a pass. `npm test` stops at the type check if that fails, so the specs haven't run.

These checks don't open the app. A change that shows on screen also needs `/run-zenithqueue`.

## Report

One line per stage, such as `types: pass`, `specs: 47 passed`, `build: pass`. For each failure give the spec's full name, `file:line` and the first lines of the error. Name any stage that didn't run.

**Skipped specs count.** Some need the owner's horizon file and skip without it. Report how many skipped. If the change touches horizon import, say plainly that it wasn't tested against a real mask.

## When something is red

Treat every failure as real. Don't re-run hoping for green.

1. Find the cause before changing anything. Is the code wrong, or does the spec expect the wrong thing?
2. Fix the cause. Never loosen a tolerance, skip or delete a spec, or add `@ts-ignore` or an `any` to get past it. If a spec's expectation is wrong, say why, with a source: a decision ID or an independent calculation.
3. Run the one file, then the full set.
4. After two failed attempts, stop and report what you tried. In `/fix-issue`, follow its stopping steps.

A spec that passes only sometimes usually reads the clock, the time zone or the network. Pass those in as arguments. If you can't fix it here, file a Finding ("New issues" in `/fix-issue`).
