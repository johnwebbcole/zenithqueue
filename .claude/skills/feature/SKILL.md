---
name: feature
description: Use when the user has a new idea for ZenithQueue, asks to add or plan a feature, or describes work that no GitHub issue covers yet.
---

# Plan a feature

Turn an idea into a GitHub issue complete enough that someone else could build it with `/fix-issue`. This skill writes the plan, not the code.

## 1. Check what exists

Search `gh issue list --state all --search "<words>" --json number,title,state,author` and `zenithqueue-design.md`. If one of the owner's issues covers it, say which, and offer to change that one instead. If someone else's does, leave theirs alone: plan a new issue in our own words, from the owner's answers, that links to it. If a decision in the design's Decisions table rules it out, name the ID and say so before going further.

Read the code it would touch, so your questions are about real choices.

## 2. Ask what only the owner knows

Work out the answers you can from the idea, the design and the code. Then print the questions that are left in one list, and ask **Ready to answer** · **Draft answers for me to correct** · **Explain more** · **Pause** with `AskUserQuestion`.

Cover these. Skip any already answered:

1. What does this let you do that you can't now? When in the night, or before it, would you use it?
2. How will you know it works?
3. Which screen is it on? What must be true first, what do you tap, and what shows that it happened?
4. At the scope, on a phone, in the dark: does it need to work there? Without a connection?
5. What should happen in the awkward cases: no darkness, no tree line loaded, nothing clear, two windows in one night, a time zone or daylight saving change?
6. Is it a setting or fixed behavior? Is it saved?
7. Does it replace or change something already there?
8. Which phase does it belong to, and how much does it matter against what is already planned?

If it is more than one unit of work, propose a split, each part useful on its own.

## 3. Write the issue

Fill in every section of `.github/ISSUE_TEMPLATE/feature.md`:

- **Goal:** user terms first, then what done looks like.
- **Design:** the decisions it must follow, by ID, with what each means for this work, and any open question it relies on.
- **Interaction model:** precondition, trigger, feedback, small-screen behavior, or "No UI".
- **Proposed approach:** the files expected, with calculations in `src/core/`. A plan, not a patch.
- **Builds on:** the functions, types and files to use, and traps in them.
- **Out of scope:** what not to add, and which issue owns it.
- **Testing:** named specs with inputs, expected values and tolerances, the awkward cases, and what to try in the running app.
- **Effort:** S, M or L. Split an L if you can.

Label it `model: opus` for numerics, algorithms or real design ambiguity, and `model: sonnet` for the rest.

Show the draft with its labels, phase and blockers. Ask **File it (Recommended)** · **File it and build it now** · **Explain more** · **Pause**. Changes can be typed in Other.

## 4. File it

Follow "New issues" in `.claude/skills/fix-issue/SKILL.md`, with `kind: feature`. If the owner's answers settled something new or changed a decision, update the Decisions table first, following "Design decisions" in `AGENTS.md`, so the issue can cite it.

Give the link and where it falls in the run order. For **File it and build it now**, continue with `/fix-issue <n>`.
