# Contributing

ZenithQueue is in early development. The [design and build plan](zenithqueue-design.md) says where it is going, and the open issues are the planned work.

## Before you start

- Pick an open issue, or open one with the Feature or Finding template. An issue is a plan, not a patch.
- Read the decisions the issue cites, in the design's Decisions table. They are settled, so raise a disagreement on the issue instead of building something different.
- Leave issues labeled `owner` or `deferred`, and any issue that is blocked by an open one.

## Code

- JavaScript and Vue, strongly typed with JSDoc. There is no TypeScript source.
- Every exported function has a JSDoc signature.
- `src/core/` has no Vue and no DOM. Specs sit beside the source as `*.spec.js`.

## Checks

```sh
npm install
npm test        # strict type check, then unit tests
```

Both must pass before a commit. Some specs need a personal horizon file and skip themselves when it is absent.

## Personal data

Never commit coordinates, horizon files or tree lines, and keep them out of issues and pull requests. Git ignores `private/` and `*.hzn` for this reason. Use a city-center or made-up site in tests.

## Pull requests

Use one branch and one pull request per issue. Branch from an up-to-date `main` and name the branch `<number>-<short-slug>`, such as `12-moon-filter`.

Put `Closes #N` in the pull request description, and note anything that differed from the issue's plan.
