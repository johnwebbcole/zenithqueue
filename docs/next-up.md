# Next up

The **Next up** screen is for use at the scope: how long the current target has, and what to shoot if it has to change. It is all red on black, to spare your night vision, and it follows the clock.

![On a phone, Next up shows the current target with its time left. A replacement is tapped and becomes the current target, then "Undo" goes back to the plan.](media/next-up.gif)

Set your site, tree line, scopes and filters on [Horizon and gear](horizon-and-gear.md), then choose tonight's scope with **Set up** on [Tonight](tonight.md). Until you have, the screen says what is missing and links there.

## Read it

| On the screen | What it means |
| --- | --- |
| **Now** and a name | The target the plan has at this moment |
| **left** | Time until this turn ends |
| The line below | What ends it, and when on your site's clock: **Behind the trees**, **Below 30°**, **Dawn**, **The moon stops it** or **Switch targets** |
| **In the east, 46° up** | Which way the current target is now, and its height above the horizon. Directions are from true north, which a phone's compass may not use |
| **Flips at** | When the target crosses the meridian and the mount has to flip. It shows only while the flip is still to come in this turn |
| The filter | The one to use for this target |
| **Then** | The next target in the plan, and when it starts |

The screen updates every 30 seconds, and as soon as the phone wakes. Where the browser allows it, the screen also stays on while Next up is open.

Before full dark it shows the first target and how long until it starts. In a gap it says **Nothing planned until** with a time. After dawn, or when no target has time left, it says so. At sunrise it moves on to the coming night.

## Change target

Under **If you have to change** are up to three targets that are clear right now and stay clear for at least 90 minutes, such as when clouds cover the current one. Each shows how long it stays clear, when it goes behind the trees (or what else ends it), and the filter. They are ranked by score and by the time left after 10 minutes of setup. One of them may be a target [too small for the plan to choose itself](tonight.md#read-a-plan).

Tap one to make it the current target. **Undo** takes it back. Your choice survives a reload, and ends when that target's clear time does, after which the plan takes over again.

**A change here changes only this screen.** The ASIAIR keeps following the plan you pasted, with its frame counts, so change the target there too. [Tonight](tonight.md) says when Next up shows a target its plan leaves out. To plan the rest of the night around your choice, tap [**Replan from now**](#after-clouds-or-a-late-start).

For example, for downtown Chicago on January 8, 2027, set up the FLT 91 on Tonight. At 10:00 PM, Next up shows the current target and three others, and tapping one swaps to it.

## After clouds or a late start

Tap **Replan from now** between full dark and dawn. The app plans the rest of the night again from that moment, with the same scope and the same rules, and leaves out what is past.

![On a phone, with a target chosen by hand, "Replan from now" is tapped. A list shows the new sequence with what is new and what is no longer planned, until "Undo replan" brings the earlier plan back.](media/replan.gif)

- **The current target** can go on without the 10 minutes of setup a new one costs, and the minutes since its turn began count toward its 90.
- **A target you chose by hand** comes first, even if others score higher. It gets at least 90 minutes, counting from when you chose it, and the rest of the night is the best plan after it. The same goes if you replan again during that turn. If it can't have 90 clear minutes, the list says it **isn't kept**, and the night is planned as if you hadn't chosen it. One [too small for the plan](tonight.md#read-a-plan) gets that one turn and no later one.
- **When less than 90 minutes are left,** no new target fits, so the current one stays until its clear time ends. With no current target, the screen says **Nothing fits in the rest of the night**.
- **What changed** is listed under **Replanned at**: each turn still to come, marked **New**, **As before** or with the times it had, then what is no longer planned.
- **Undo replan** brings back the earlier plan, and any target you had chosen by hand. If you choose another target after replanning, **Undo** takes that back first.

A replan survives a reload. **Hit the trees** keeps it too: the night is planned again with the new trees, still from the time you replanned. If the trees put another target in place of the current one, tap **Replan from now** once you have moved to it, so the plan and its counts start from there.

**The ASIAIR doesn't know.** Tap **Copy this one on Tonight**, which has the new plan with [new frame counts](tonight.md#after-a-replan).

The app can't tell how long clouds covered a target, or whether you began late. It takes the current target as set up and shot since its turn began.

For example, for downtown Chicago on January 8, 2027, with the FLT 91 set up: at 1:30 AM, choose a target under **If you have to change**, then tap **Replan from now**.

## When the target fades into branches

Tap **Hit the trees** as soon as you see it. There is no question to confirm. The app takes the current target's direction and height above the horizon at that moment, and raises the tree line you are using to it. The line slopes back to what it was 3 compass degrees to each side, and no part of it is ever lowered. Your other tree lines don't change.

![On a phone, "Hit the trees" is tapped. A note says how high the trees are now and another target takes the current one's place, until "Undo" puts the tree line back.](media/hit-the-trees.gif)

A note says what happened, such as **Trees raised to 41° in the southwest**, and the screen plans again at once, so **Now** may show another target. The whole night, or what is left of it after a [replan](#after-clouds-or-a-late-start), is planned again with the new trees, which also changes Tonight and Targets. **The ASIAIR doesn't know**, so change its target too.

- The usual 2° margin still applies on top, so tap when the trees reach the target. There is no need to aim high.
- **Undo** puts the tree line back exactly as it was. It lasts until your next change: another **Hit the trees**, a change of target, a replan, or an edit to that tree line. It is gone after a reload, but the raised trees stay.
- If the trees there were already that high, the note says so and nothing changes.
- The button is off when there is no current target, and for two seconds after a tap, so a double tap doesn't count twice.

The correction is part of the tree line, so it stays on your device and goes into your [backup file](horizon-and-gear.md). Back up after a night of corrections.

For example, for downtown Chicago on January 8, 2027, with the FLT 91 set up: if the current target fades at 3:05 AM, tap **Hit the trees**, then read what to shoot under **Now**.

## At the scope

Next up works with no connection, like the rest of the app once it is [saved for offline use](offline.md). Turn the phone's brightness down too: the app can't, and it can't recolor the phone's own status bar.
