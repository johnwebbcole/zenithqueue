---
name: refactor-ui
description: Use when asked to split up, clean up or restructure a ZenithQueue screen or Svelte component, or when one is long, mixes calculation with layout, or is hard to test.
---

# Refactor a screen

Turn a large screen into a thin one made of small, tested components. What the user sees and does stays the same.

**Signs it is worth doing:** markup over about 100 lines, several distinct sections, calculation inside a `.svelte` file, or markup repeated on another screen. Short and clear is fine as it is.

If you notice this while working on something else, file a Finding ("New issues" in `/fix-issue`) rather than doing it there. If the user asks for it directly, do it on its own branch.

## 1. Plan the split

Read the whole file and what it imports. Sort what you find:

| Found | Where it goes |
| --- | --- |
| Calculation, parsing, ranking, formatting rules | A function in `src/core/`, with a spec |
| Saved settings and their loading | `src/state.svelte.js` |
| A section with one job, or markup used twice | A component in `src/components/` |
| Layout, and passing data between parts | Stays in `src/screens/` |

List the new files with one line each on their job, props and events, then carry on. Ask only if the split would change what the user sees.

Keep `src/components/` flat, with names that say what each shows, such as `HorizonChart.svelte`. Don't make a component that only wraps one element.

## 2. Pin down today's behavior

Before moving anything:

1. Run `npm test`, which must be green.
2. Use the screen with `/run-zenithqueue` at 390 px and laptop width. Note what it does, including errors and empty states. Keep screenshots in the scratch folder.
3. Write specs for any logic you will move that has none, following `/tdd`. These must pass once the code is moved.

## 3. Move one piece at a time

Run `npm test` after each.

- **Props in, events out.** Components never import `src/state.svelte.js`. The screen reads settings and passes them down. This is also what lets a spec render the component.
- Type props with a JSDoc `@type` on `$props()`, as `HorizonChart.svelte` does. Pass events out as callback props, such as `onsave`.
- Take colors from the CSS variables in `src/style.css`. Add a variable rather than a one-off color, so Next up can turn red on black.
- Use real buttons, labels and headings. Keep existing `aria-` attributes and `role="alert"` on errors. Make touch targets at least 44 px.
- Give each new component a spec that renders it, including its empty state.

## 4. Check it

1. `npm test && npm run build`
2. Repeat step 2's walk-through at both widths, with the console open. It must match your notes.
3. Read the diff for behavior that changed by accident. Fix it, or if it was a bug already, file it.

Finish with `/commit`, or with `/fix-issue` step 5 when this is an issue. Say what moved where, and that behavior is unchanged.
