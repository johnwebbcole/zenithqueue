# ZenithQueue

The design and build plan is `zenithqueue-design.md`. The app is free, with no purchases or ads.

## Code

- JavaScript and Vue, strongly typed with JSDoc. No TypeScript source. Every exported function has a JSDoc signature.
- `npm test` runs the strict type check and the unit tests. Both must pass before a commit.
- `src/core/` has no Vue and no DOM. Specs sit beside the source as `*.spec.js`.
- Never commit coordinates or tree lines. They live in `private/` and `*.hzn`, which git ignores. Keep them out of issues too.

## Tasks

The todo list is GitHub issues, not files. It follows WarpCad's `TODO/` structure:

- **One issue per unit of work**, self-contained, using the Feature or Finding template. An issue is a plan, not a patch.
- **Labels:** one each of `kind:`, `category:`, `priority:` and `model:`. `owner` marks work only the owner can do. `deferred` marks parked work.
- **Milestones** are the phases in the build plan.
- **Dependencies** use GitHub's "blocked by" links. Don't start an issue while one that blocks it is open.
- **What's next:** the earliest open milestone, then the highest priority, then the lowest number. Skip `owner`, `deferred` and blocked issues.
- **Finishing:** put `Closes #N` in the commit or pull request. Note anything that differed from the plan in a comment.
- **New problems** found along the way become their own Finding issue.
