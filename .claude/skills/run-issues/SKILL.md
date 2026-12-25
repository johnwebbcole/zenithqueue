---
name: run-issues
description: Use when the user asks to run the issues, work through the ZenithQueue backlog or issues, build several issues unattended, or keep going without them. Works alone or as /loop /run-issues.
---

# Run the backlog

Work through ready issues with `/fix-issue`, one at a time, each in its own agent, then check in. The result is a set of open pull requests for the owner to review.

**Arguments:** a number sets the batch size (default 3). `/run-issues 5` builds up to five.

**Merging sets the pace.** An issue blocked by another can't start until that one's pull request merges, and only the owner merges. So a batch often ends because everything left waits on review. That is a normal ending, not a failure.

## 1. Start

1. Read fresh: `git fetch --prune`, `git status --short`, `node scripts/roadmap.mjs`, `gh pr list`. Never reuse an earlier turn's answer.
2. If the working tree has uncommitted changes, stop and go to the check-in. They are the owner's.
3. Print the plan and carry straight on without asking: the issues this batch will build, in order, with their models; the ones that need a merge first, and which; the ones only the owner can do. If the script printed problems, list them.

An issue that is `in progress` with no pull request was cut short, or another session has it. Don't take it. Name it in the check-in.

## 2. Build one issue

1. Take the next: `node scripts/roadmap.mjs next --skip=<failed this batch>`. Exit code 5 means nothing is ready: go to the check-in.
2. Spawn one `Agent` and wait for its result before doing anything else in the repository, since you share a working tree. Use `subagent_type: "claude"`, and `model` set to the issue's `model` value. Brief it with:
   - "Follow `.claude/skills/fix-issue/SKILL.md` for issue #<n>, start to finish. You are already the right model, so write the code yourself."
   - The issue in full, from `gh issue view <n> --json title,body,labels,comments`.
   - "Nobody can answer you. Decide what is reversible, list it under 'For the owner', and finish. If you truly can't, follow the skill's stopping steps and return the question."
   - "Report the pull request link, the test output, what you did in the running app, what differed from the plan, and any issues you filed."
3. Check the result yourself. Don't rely on the report:
   - `node scripts/roadmap.mjs` shows the issue `in review`.
   - `gh pr diff <pr> --name-only` lists only files the issue explains. Read the diff of any that surprise you.
   - `git switch <branch> && npm test && npm run build` passes, then `git switch main`.
   - The diff agrees with each decision the issue cites. Check this yourself against the Decisions table; "Decisions followed" in the pull request is only a claim.
   - Nothing personal is in the diff: no coordinates, tree lines or `.hzn` content.
   - A change that shows in the app was used in the running app. If the report doesn't say so, do it now.
4. Print two or three lines: the issue, its pull request, what was checked, and anything for the owner.

**On a failure,** make sure the unfinished work is stashed under the issue's number, the issue has a comment naming the branch and the stash, and the tree is back on a clean `main`. Skip that issue for the rest of the batch and carry on. After two failures in a row, stop: the cause is probably shared.

Repeat until the batch is full, nothing is ready, or three hours have passed.

## 3. Check in

Print:

- **Built:** each pull request, with what it does and what merging it unblocks, in the order to merge them.
- **For you:** assumptions to confirm, and tests only the owner can do.
- **Failed or cut short:** which, why, and the branch and stash.
- **Next:** what is ready now, and what becomes ready after merging.
- **Phase finished:** if merging would close the last issue in a phase, quote the milestone's "Done when" and say it needs trying for real.

Then ask one question with `AskUserQuestion`. Put the pull request numbers and titles in the question, so it makes sense on a phone.

| Situation | Options |
| --- | --- |
| Pull requests are waiting | **I've merged them, continue (Recommended)** · **Merge them for me, then continue** · **Explain more** · **Pause** |
| More is ready, nothing waiting | **Continue (Recommended)** · **Answer owner items (`/owner`)** · **Explain more** · **Pause** |
| Two failures, or a dirty tree | **Fixed, continue** · **Look into it now** · **Explain more** · **Pause** |
| Only owner work is left | **Answer owner items (`/owner`) (Recommended)** · **Plan a new feature (`/feature`)** · **Explain more** · **Pause** |

In the first case, also say that typing "continue without merging" in Other builds whatever else is ready.

**Merge them for me** covers only the pull requests named in that question. Take them in the order printed. For each: check that it is mergeable; if it conflicts, merge `origin/main` into its branch, resolve, run `npm test` and push; then `gh pr merge <pr> --squash --delete-branch`. After each merge, update `main` and run `npm test`. Stop at the first failure.

To continue, start again from step 1 with a new batch.

## In a loop

Under `/loop /run-issues`, one firing is one batch. After the check-in's answer:

- **Continue:** run the next batch now.
- **Pause:** `ScheduleWakeup` with `stop: true`.
- **No issues left open:** say so, and `stop: true`.

Don't schedule wakeups to watch for a merge. The check-in question already waits for the owner.
