---
name: docs
description: Use when asked to update or check ZenithQueue's documentation, README, help or credits, or when a change alters how the app is used, set up or built.
---

# Update the docs

Make the documents match what the app does now.

## 1. Find what changed

On an issue branch, read `git diff main...HEAD`. Otherwise use the range given, or the commits since `README.md` last changed: `git log --oneline $(git log -1 --format=%h -- README.md)..HEAD`.

List what a user or contributor would notice. Changes to internals alone need no docs.

## 2. Update the right file

| File | Reader | What belongs there |
| --- | --- | --- |
| `README.md` | Someone deciding whether to use the app, or running it | What it does today, setup, credits. How to use each finished screen, under "Using it" |
| `docs/<screen>.md` | Someone using the app | Longer how-to pages. Start this folder only when "Using it" outgrows the README, and link each page from there |
| `CONTRIBUTING.md` | Someone sending a change | Setup, checks, pull request rules |
| `AGENTS.md` | Coding agents | Rules, commands, skills |
| `zenithqueue-design.md` | Whoever builds the next part | Explanations that the change made wrong |

**The Decisions table is not yours to edit.** If the app and a decision disagree, report it.

## 3. Write it

- Describe only what works now. Planned work stays in the design and the issues.
- Write how to use it, not how it works inside. Use the exact words on screen.
- Give each how-to one worked example, with a public city as the site.
- State units and conventions wherever someone reads or types a number: degrees above the horizon, compass degrees clockwise from north, local or universal time.
- Say what to do when it goes wrong: no tree line loaded, a file that won't import, nothing clear tonight.
- Credit every data or image source with its license (D-35).
- Take pictures from the preview build with a made-up site, never the dev server, and give them alt text that says what they show. See `/run-zenithqueue`.

Remove anything about features that are gone.

## 4. Check it

Run each command you wrote. Follow each how-to in the running app, word for word. Check that links and file paths resolve.

Report each file changed and why, and anything you found wrong but left alone.
