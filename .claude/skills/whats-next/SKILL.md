---
name: whats-next
description: Use when the user asks what's next, where the project stands, what is blocked, which pull requests are waiting, or what decisions are needed from them, or comes back to ZenithQueue after a break.
---

# What's next

Give a cold-start briefing on the GitHub issues, then ask for the decisions only the owner can make, one at a time.

Write for someone who has been away for weeks. Never use a bare `#12`: say what the issue is in plain words the first time it appears.

**This skill may change** only what the owner's answers call for (step 4). It never starts an issue, edits code or merges on its own judgment.

## 1. Read the state

Run these fresh every time, in parallel:

- `node scripts/roadmap.mjs`: every open issue in run order with its state, then any problems.
- `gh pr list --json number,title,url,headRefName,isDraft,mergeable,reviewDecision,statusCheckRollup,body`
- `gh api 'repos/{owner}/{repo}/milestones?state=open' --jq '.[]|{number,title,open_issues,closed_issues,description}'`
- `git fetch --prune`, then `git status -sb`, `git branch -a -vv` and `git log --oneline -5 origin/main`

For each issue you will describe, read `gh issue view <n> --json title,body,labels,comments`. Decisions are recorded in comments.

## 2. Find the questions

Keep only what needs the owner:

1. **Pull requests waiting for review.** Name what each one unblocks. Work that depends on it can't start until it merges.
2. **Assumptions** listed under "For the owner" in an open pull request.
3. **Open questions** in issue comments with no later `**Decided` comment.
4. **Work cut short:** an issue `in progress` with no pull request. Check for a `<number>-*` branch and say what is on it.
5. **A finished phase:** an open milestone with no open issues. Its description says "Done when"; ask whether that is true in real use.
6. **Open questions in the design** (`Q-nn`) that a ready issue cites.
7. **Problems** the script printed, and any **finished work to check** after a decision changed.

Issues labeled `owner` are not questions. List them, and leave asking to `/owner`.

Rank: whatever blocks the first ready issue, then whatever blocks the most work, then the rest.

## 3. Write the briefing

Print these sections, leaving out empty ones:

- **Where things stand:** one or two sentences, then a table of open phases: phase, closed/total, what remains. One line on the repo: branch, uncommitted files, unpushed commits.
- **Waiting for your review:** pull request, what it does, what it unblocks, checks.
- **Ready to run:** table in the script's order: issue, what it is, priority, model. Mark the first **next**.
- **Blocked:** issue, what it is, what it waits on.
- **Only you can do:** the `owner` issues, those that block other work first.
- **Problems:** what disagrees, and the fix.
- **Questions:** numbered. Each has the question, three sentences of background, the options with your recommendation, and what stays stuck if deferred.

## 4. Ask, record, repeat

Ask the questions in order with `AskUserQuestion`: your recommendation, the best alternative, **Explain more**, **Defer**. Record each answer before asking the next:

| Answer | What to do |
| --- | --- |
| A decision | Comment on the issue that owns it: `**Decided YYYY-MM-DD:** <answer>. <reason, if given>`. If it settles or changes something in the design, update the Decisions table too, following "Design decisions" in `AGENTS.md`, then every issue the script reports. If it changes scope, edit the issue body to match. If it changes order, change the labels, milestone or blocked-by links that set the order. |
| A phase is done | Close the milestone: `gh api -X PATCH repos/{owner}/{repo}/milestones/<number> -f state=closed` |
| Phase not done | File what is missing as an issue in that milestone (steps under "New issues" in `/fix-issue`). |
| Check finished work | Compare its code with the new decision. File a finding if it is wrong. Then cite the new ID in the closed issue. |
| Fix the problems | Correct the labels, links, project rows, sections or citations named. |
| Defer | Change nothing. It comes up again next time. |

If there are no questions, say "No open decisions" and stop. Don't invent any.

End with two lines and no question: **Next for you**, and **Next to build**.
