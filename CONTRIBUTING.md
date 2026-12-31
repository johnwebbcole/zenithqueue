# Contributing

ZenithQueue is in early development. The [design and build plan](zenithqueue-design.md) says where it is going, and the open issues are the planned work.

## Before you start

- Pick an open issue, or open one with the Feature or Finding template. An issue is a plan, not a patch.
- Read the decisions the issue cites, in the design's Decisions table. They are settled, so raise a disagreement on the issue instead of building something different.
- Leave issues labeled `owner` or `deferred`, and any issue that is blocked by an open one.

## What happens to your issue

Much of the work here is done by coding agents, and they act only on what the owner writes. The roadmap script lists an issue from anyone else as `untriaged`, and no agent builds it as it stands.

The owner reads it. If the idea is accepted, the owner files a new issue that links to yours, and the work happens there. Comments and reviews are read the same way: they inform the owner, but agents don't act on them. Agents don't merge pull requests from other people either. The owner reviews those.

## Code

- JavaScript and Svelte 5, strongly typed with JSDoc. There is no TypeScript source.
- Every exported function has a JSDoc signature.
- `src/core/` has no Svelte and no DOM. Specs sit beside the source as `*.spec.js`.

## Checks

```sh
npm install     # also turns on the pre-push hook
npm test        # strict type check, then unit tests
```

`npm test` must pass before a commit.

`git push` runs the type check, unit tests, a build and the decisions check, all at once, and pushes nothing if one fails. It tests the files on disk, so it stops when tracked files have uncommitted changes, or when what you push isn't checked out. Untracked files are tested too, although they aren't pushed. The decisions check needs [`gh`](https://cli.github.com) signed in with access to the roadmap project. Without that it is skipped, and the push goes on.

If `core.hooksPath` is already set, `npm install` leaves it alone and says so. Once the hook is on, git no longer runs hooks from `.git/hooks`.

Some specs need a personal horizon file and skip themselves when it is absent.

After changing `tools/previews/`, also run `npm run test:previews`. [Its README](tools/previews/README.md) says how to set up Python.

## Offline use

`npm run build` writes `dist/sw.js`, a service worker made from `src/sw/worker.js` and the list of built files. It serves only those files. The dev server has none, so try it with `npm run build && npx vite preview`. After another build, the open app offers **Reload** instead of changing by itself.

## Documentation

User pages are in `docs/`. Their GIFs are recordings of the app, made by Playwright and converted by ffmpeg, never captured by hand.

```sh
brew install ffmpeg               # once, on a Mac
npx playwright install chromium   # once
npm run docs:media                # record every movie and convert it to a GIF
```

To add one, write a `record(page, '<name>', …)` test in `e2e/docs/<topic>.docs.js`, using the helpers in `support.js`. Run `npm run docs:media`, watch the GIF, then show `docs/media/<name>.gif` on a page with alt text that says what happens. To redo only one, run `npm run docs:movies -- -g <name>` and then `npm run docs:gifs`.

- One task per GIF, at most 20 seconds and 1.5 MB. The converter refuses anything larger.
- Recordings use the production build and a made-up tree line, so they can't show anyone's real site.
- A recording that visits **Targets** calls `examplePreviews`, so it shows made-up pictures, never survey images.
- Recordings, specs and scripts never contact a weather service. One that turns on the forecast answers for Open-Meteo's two addresses and Canada's one with made-up cloud, temperatures, haze and seeing, as `cloud-forecast.docs.js` does.
- Recordings block the service worker, so nothing about offline use appears in them.
- `npm test` fails if a link is broken, a GIF is unused, or a recording script changed since its GIF was made. It can't tell when the app itself changes, so record again after changing a screen that a GIF shows.

## Credits

Every image source, target catalog and package built into the app needs an entry in `src/data/credits.js`, with the credit line copied from its own page and the day you read it. `npm test` fails for a source with no entry, and `npm run build` fails for a package with none.

## Compass correction

`src/data/wmm.js` holds the World Magnetic Model for 2025 to 2029. After December 31, 2029 the correction is marked out of date and slowly gets worse, so replace it when the next model comes out, about every five years:

1. Download the new coefficient file and its test values from [NOAA's page](https://www.ncei.noaa.gov/products/world-magnetic-model). Never use an online declination calculator, which takes a site's position.
2. Replace the coefficients, the epoch and the last day in `src/data/wmm.js`, and the test values in `src/core/fixtures/`.
3. Update its entry in `src/data/credits.js`, and the dates in `declination.spec.js`.

## Personal data

Never commit coordinates, horizon files or tree lines, and keep them out of issues and pull requests. Git ignores `private/` and `*.hzn` for this reason. Use a city-center or made-up site in tests.

## Pull requests

Use one branch and one pull request per issue. Branch from an up-to-date `main` and name the branch `<number>-<short-slug>`, such as `12-moon-filter`.

Put `Closes #N` in the pull request description, and note anything that differed from the issue's plan.

No checks run on GitHub, so your pull request arrives untested. The owner reads the changes first, since running tests runs their code, then runs `npm test` before merging. Read them on GitHub before checking the branch out: with the hook on, git runs whatever that branch has in `scripts/hooks`.
