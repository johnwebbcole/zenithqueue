---
name: commit
description: Use when asked to commit ZenithQueue changes, write a commit message, or draft a social post about a change, and when another skill reaches its commit step.
---

# Commit

Make one focused commit with a message that explains why, and check every claim in it.

**Arguments:** `yolo` commits without asking. `post` also drafts social posts.

## 1. Look

Run `git status --short`, `git diff`, `git diff --staged` and `git log --oneline -5`. Read the changes in full.

- **Branch:** issue work never goes on `main`. If you are on `main` with issue work, create `<number>-<short-slug>` first. Work that belongs to no issue may go on `main`.
- **What to include:** if something is already staged, commit exactly that. Otherwise include only changes that belong together. Leave unrelated edits alone and name them in your report.
- **Never commit** coordinates, tree lines, `.hzn` files, `private/`, screenshots of the owner's site, or secrets. Read the staged diff for these. Git ignores the files, but not numbers pasted into a spec.

## 2. Test

Run `npm test`. Never commit on red. If it already passed on exactly these files in this session, don't repeat it.

## 3. Write the message

```
<What the commit does: imperative, sentence case, under 72 characters>

<Why, in one to four sentences: the problem, or the choice made and its
reason. Cite decision IDs. Don't restate the diff.>

<Closes #12, if it finishes an issue>

<attribution lines from the session's instructions>
```

Match the existing history: "Add the first 50 targets", with no `feat:` prefix.

**Check each claim** in the body against the diff, the git log, the issue, or output from this session. Cut any you can't support. These go wrong most often: measurements, "finally" or "for months", "the only place", and what the owner wanted or tried.

## 4. Commit

Stage files by name, then check `git diff --staged --stat`. The author email must be the GitHub noreply address: `git config user.email`.

Commit without asking when the user asked for the commit, with `yolo`, or when working on an issue. Ask first only if what to include is unclear.

Don't use `--no-verify`, and don't amend a pushed commit. **Push** only for issue work on its own branch, or when asked.

Report the commit's hash and subject, and anything left out.

## Social posts

Only with `post`, or when asked. Write them after the commit, for something a user of the app would notice.

- **Bluesky:** 300 characters or fewer, including the disclosure.
- **LinkedIn:** two or three short paragraphs.

Say what it does for someone imaging from a yard with trees. End on a fact or a link, not a question. Add a short disclosure, such as "Built with Claude Code." Say "reviewed by me" only if the owner did review it. Check claims as in step 3, and follow the style rules in `/humanize`. Never name or show the owner's location or tree line.

Append drafts to `private/posts.md`, which git ignores, with the date and commit. Show them in the reply too. Never publish them.
