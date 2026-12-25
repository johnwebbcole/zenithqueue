---
name: tdd
description: Use when adding or changing one behavior in ZenithQueue's code, fixing a bug that needs a failing spec first, or when asked for TDD, red-green or a test for something.
---

# Red, then green

One behavior per cycle: a failing spec, the least code that passes, then tidy up.

## 1. State the behavior

Write it as one sentence with an input and an expected result, such as "a target clear for 85 minutes isn't listed". Take it from the issue's Testing section or the decision it cites. Ask only if neither settles it.

Read the neighboring spec first, for its style, helpers and tolerances.

## 2. Red

Write only the spec, beside the source as `*.spec.js`. Run it with `npx vitest run <file>`. It must fail because the behavior is missing, not because of a typo or a bad import. If it passes, the behavior exists already or the spec doesn't test it. Find out which before going on.

- **Expected values come from outside the code:** a decision, a published figure or an independent calculation. Never paste in what the code returned.
- **Numbers need a tolerance** (`toBeCloseTo`, or a stated limit), chosen from what matters at the telescope.
- **Pass in the date, time zone and site.** Don't read the clock. Use a city-center or made-up site, never the owner's.
- **Cover the edges that apply:**
  - exactly at a limit, such as 90 minutes, 2° or 40°
  - compass directions either side of north (359° and 1°)
  - a night that crosses midnight, or a daylight saving change
  - a night with no darkness
  - no tree line loaded, or an empty target list
  - a target that never rises, never sets, or has two windows

**Components** can be tested without a browser. Render them to a string and check what appears:

```js
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { expect, it } from 'vitest'
import HorizonChart from './HorizonChart.vue'

it('draws a 20° tree line at the right height', async () => {
  const points = [{ az: 0, alt: 20 }, { az: 180, alt: 20 }]
  const html = await renderToString(createSSRApp(HorizonChart, { points }))
  expect(html).toContain('0,140')
})
```

This works only for components that take props. Anything importing `src/state.js` fails, because that reads `localStorage` on load. It can't click, either: put the logic behind a click in `src/core/` and test it there, then try the click with `/run-zenithqueue`.

## 3. Green

Write the least code that passes. Calculations go in `src/core/`, with a JSDoc signature. Run the file again, then `npm test`.

## 4. Tidy up

With everything green, remove duplication and improve names, without changing behavior. Run `npm test` again, then start the next behavior.
