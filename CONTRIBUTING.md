# Contributing

ZenithQueue is in early development. The [design and build plan](zenithqueue-design.md) says where it is going, and the open issues are the todo list.

## Before you start

- Pick an open issue, or open one with the Feature or Finding template. An issue is a plan, not a patch.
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

Put `Closes #N` in the commit or pull request, and note anything that differed from the issue's plan.
