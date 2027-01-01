# Tonight

The **Tonight** screen plans the whole night once for each scope, suggests which one to set up, and then shows only the one you choose. The plans are alternatives: you set up one scope a night.

![On a phone, Tonight suggests a scope and shows each one's plan as bars. Marking the seeing steady changes the suggestion. Choosing "Set up FLT 91 + 0.8x" leaves only that scope's plan, with charts against the trees.](media/tonight.gif)

Set your site, import your tree line and set up a scope and a filter first, on [Horizon and gear](horizon-and-gear.md). Until you do, the screen says which is missing and links there.

## Choose a scope

1. Open **Tonight**. **Evening of** starts at tonight. To plan another night, pick the date the evening falls on, at your site, or step to it with **Previous night** and **Next night**. **Tonight** brings you back. A reload keeps the date, and the screen names it where it would say "tonight".
2. Mark **Seeing tonight**: how steady the stars look. It starts at **Average**.
3. Read the suggestion and compare the plans. The suggested scope is listed first.
4. Choose **Set up**, with the scope's name, for the one you will use. It needn't be the suggested one. **Change scope** brings them all back.

For example, for downtown Chicago, pick January 8, 2027, then tap **Steady**, **Average** and **Poor** to see how the seeing moves the suggestion.

Your choice and the seeing are kept in this browser for that date only, so another night starts afresh. The app remembers the last 30 dates you marked. They are not part of a [backup](horizon-and-gear.md#back-up-and-restore).

## Read a plan

Each target in a plan has a bar running from full dark on the left to dawn on the right, on your site's clock. The times under it give **Dark** and **Dawn** at the two ends and the hours between, with faint lines up through the bar and the chart. While you compare scopes, they are given once under each scope's list. On a phone the hours are two apart, and one with no room beside its neighbor keeps its line without the time.

For example, for downtown Chicago on January 8, 2027, the axis runs from **Dark 6:16 PM** to **Dawn 5:38 AM**.

- **Pale** is when the target is clear to shoot: above your trees and 30°, with the moon not spoiling it.
- **Solid** is when the plan shoots it. The first 10 minutes of each turn go to slewing, centering and focusing.
- Under the bar are the start and end times, the filter to use, and why the turn ends: **trees**, **too low**, **dawn**, **moon**, or **next target**, when something better takes over.
- The **white mark** on the bar is the meridian flip: when the target passes its highest point and the mount has to turn over to keep following it. **Flips at** gives the time.
- **Mosaic** means the target is bigger than one picture through that scope.

Each turn lasts at least 90 minutes. The plan is the one with the most time on high-scoring targets across the whole night, so it may not start on the best target up at dusk. [Targets](targets.md#see-what-makes-the-score) explains the score.

On a scope with an image scale of 1 arcsecond per pixel or more, such as the FLT 91, the plan leaves out targets too small for its picture: those whose long side is under 5% of the picture's short side, about 6′ on the FLT 91. If nothing else is clear, that time stays empty. They are still listed and scored on [Targets](targets.md), and you can [choose one by hand](next-up.md#change-target) on Next up.

For example, from downtown Chicago with no trees in the way, the FLT 91's plan for December 30, 2026 ends on Jones-Emberson 1, 6.3′ across, and not on the Owl Nebula, which scores higher but is only 3.4′.

A flip in the middle third of a turn shorter than 2 hours splits it into two short pieces. The planner avoids that when it can do so for no more than 2% of the plan's total, by changing where turns meet or which target it shoots. When it can't, the line reads **in the middle of a short turn**, so you can decide whether that target is worth it.

For example, from downtown Chicago on January 8, 2027, the Flaming Star Nebula flips at 9:54 PM if the plan is shooting it then. In a turn of several hours, that does no harm.

The time is when the target crosses the meridian. The ASIAIR does the flip, and may be set to wait some minutes past it. The frame counts don't allow for the time a flip takes.

## How the scope is suggested

The app adds up each plan: every target's score times its minutes after setup. Then it allows for the seeing. A scope with an image scale under 1 arcsecond per pixel, such as the EdgeHD 8, shows blur first, so its total is multiplied by 1 in steady seeing, 0.9 in average and 0.6 in poor. The larger result wins. A tie goes to the scope with the larger image scale.

A target you have nearly finished counts for more. Once you have at least three quarters of a target's [goal](targets.md#hours-and-goals), the time a plan spends on it is worth a quarter more in this comparison, up to the hours it still needs. It doesn't change either plan or any score. With no goals set, nothing changes.

The line says why:

| It says | What it means |
| --- | --- |
| a stronger night than with … | Its plan totals more |
| as strong a night as with … | The two are equal |
| because the seeing counts against … | In steady seeing the other scope would win |
| because the moon costs … more | With no moon the other scope would win |
| because the moon leaves … nothing to plan | The other scope has targets only when the moon is left out |
| with nothing to plan for … | The other scope has no target on that night |
| because … needs … more hours | Without the extra for a nearly finished target, the other scope would win |

When the suggested plan shoots a nearly finished target, the line also says how many hours it still needs. For example, with 6 hours on the Heart Nebula and a goal of 8, it ends **and the Heart Nebula needs 2 more hours**. With more than one, it names the one that counts for most.

## After choosing

The screen shows that scope only, with the hours of full dark, when the moon is up and how much of it is lit, and a chart for each target. Each chart shows height above the horizon, from 0° to 90°, with the bar below it. Above it, [compass letters](targets.md#which-way-it-is) show which way the target is as the night goes on, and under each turn's times a line gives the direction and height at its start and end. A key above the first chart has a sample of each mark:

| In the key | What it is |
| --- | --- |
| Target | Thin line: the target's height above the horizon |
| Target while planned | The same line, thick and orange while the plan shoots it |
| Trees in its direction | Green: your trees in whatever direction the target is at that moment |
| Moon | Dotted line: the moon's height. It is left out when the moon stays down all night |
| Lowest altitude | Blue dashed line, at your scope's lowest altitude, such as 30° |
| Clear to shoot, Planned, Meridian flip | The marks on [the bar](#read-a-plan). Meridian flip is left out when there is none |

For example, for downtown Chicago on January 8, 2027, with the FLT 91 and no trees in the way, the Monkey Head Nebula's turn reads **From east, 30° up, to west, 30° up**: it starts 30° above the eastern horizon and ends 30° above the western one. Directions are from true north, so a phone's compass set to magnetic north reads a little differently.

Where there is room, the dashed line is also labeled **30° lowest** and the moon's curve **Moon**, on the chart itself.

With the [forecast](targets.md#cloud-transparency-and-seeing-by-the-hour) on, each chart has the night's cloud, transparency and seeing under it, hour by hour. With [your own Astrospheric key](targets.md#use-your-own-astrospheric-key), they come from Astrospheric. The seeing shown there never marks **Seeing tonight** for you.

Tap a target's name for its [larger chart](targets.md#see-why-a-window-starts-and-ends). **Targets** also starts on the scope you chose.

## Copy the plan to the ASIAIR

![On a phone, a temperature drop of 8 is entered under the chosen scope's plan, "Copy plan" is tapped, and the checklist of filters and frame counts follows.](media/copy-plan.gif)

After you choose a scope, **Copy to the ASIAIR** is under its plan. Run ZenithQueue and the ASIAIR app on the same phone or tablet, so they share the clipboard.

1. Enter **Exposure length, seconds**. It starts at 300, is kept with your settings, and goes into a [backup](horizon-and-gear.md#back-up-and-restore).
2. Enter **Temperature drop overnight, °C**: how far you expect it to cool while you image. It is kept for that date only, and 0 means none. Or let the [forecast fill it in](#let-the-forecast-fill-in-the-drop).
3. Tap **Copy plan**. In the ASIAIR app, open a plan and use its import to paste.
4. Start the ASIAIR plan at the time the **Checklist** gives, on your site's clock.
5. For each line of the checklist, set the filter, exposure, number of frames and camera angle in the ASIAIR. Pasting brings only names and positions.

For example, for downtown Chicago, choose January 8, 2027 and the FLT 91, then enter a drop of 8. The frame counts go down, to leave time for four refocus runs.

The ASIAIR has no stop time for each target, so the number of frames is what moves it to the next one. A count allows 10 minutes of setup, 8% for dithering and downloads, and a 3-minute refocus for each full 2 °C of the drop. These are guesses, so watch the first nights. Once your own images show how long each really takes, the counts use [the measured times](horizon-and-gear.md#measured-times), and the line above **Copy plan** gives the ones in use.

### Let the forecast fill in the drop

Under the field, tick **Use a cloud and temperature forecast**. It is off until you turn it on, and is the same setting as [on Targets](targets.md#use-a-cloud-and-temperature-forecast), which says what it sends and how often.

- The field then shows the most it is forecast to cool, in °C, from any hour of full dark to a later one. For example, a night that goes 14, 12, 9, 6, 7 °C has a drop of 8.
- Under it is how old the forecast is, such as **From the forecast, fetched 2 hours ago**. With no connection, the last forecast is used.
- Type a number to use yours instead, for that night only. A drop you had already entered stays, even 0. Empty the field to go back to the forecast.
- **No forecast** means it doesn't cover that whole night, so the field shows 0. Type the drop yourself.

The forecast is for your position rounded to about 10 km, not for your yard. If your yard cools more than its surroundings, type a larger drop.

### After a replan

When you choose [**Replan from now**](next-up.md#after-clouds-or-a-late-start) on Next up, this screen shows and copies that plan, and says **Replanned at** with the time. Stop the ASIAIR's old plan, then paste the new one and start it.

- The counts run from the time of the replan. If it is much later when you paste, replan again first.
- A turn already under way has no setup left to allow for. If you have to set it up again, use the smaller count given under it.
- **Temperature drop** is still shared over the turns listed. The forecast's drop runs from the time of the replan. If you type it, enter only the drop you expect from now on.

### When nothing is planned for a while

The plan can leave a gap, when nothing is clear of your trees for long enough. When one target's frames finish, the ASIAIR goes on to the next, which may still be behind the trees. The checklist marks the gap above the line that follows it. Do one of these:

- **Delay the target,** if your ASIAIR app lets you set a delay before it. Some users report such a setting; ZWO's manuals don't describe it for a plan. The checklist gives the delay in minutes and in seconds, so match the unit the app asks for.
- **Start a new plan.** Leave that line and those after it out of the plan before it. **Copy plan from**, with the time, copies them for a new one. When the earlier plan ends, start the new one with the time the checklist gives. A night with two gaps takes three plans.

For example, if one turn ends at 9:00 PM and the next starts at 9:40 PM, the delay is 40 minutes, or 2400 seconds.

The delay is the length of the gap. Frame counts are rounded down, so the target before it can finish a few minutes early, and the delayed one then starts that much early.

The camera angle is where the top of the frame points, in degrees from north through east. It is the angle you set on the [target's page](targets.md#frame-it). If you haven't set one, a galaxy gets the angle that lays the frame's long side along it, and other targets say **not listed**. Check it against what the ASIAIR reports after a plate solve.

**Copy coordinates** copies one target's right ascension and declination (J2000) in plain words, to type by hand. If a button says **Couldn't copy**, the text appears selected below it: copy it from there. A browser refuses the clipboard on a page that isn't served over `https` or from `localhost`.

ZenithQueue works with the ASIAIR app. ZWO didn't make or endorse it.

To shoot a target the plan doesn't have, open its page on **Targets**: [Shoot this](targets.md#get-what-you-need-to-shoot-it) gives the same details for it alone.

## If there is no plan

| The screen says | What to do |
| --- | --- |
| It never gets fully dark on that date | Far from the equator, summer nights can stay in twilight. Pick another date. |
| Nothing to plan | No target is clear of your trees and the moon for 90 minutes in one stretch. Pick another date, further from the full moon, or check your tree line on the **Horizon** screen. If it adds that targets too small for the scope are left out, some are clear, but [too small to plan](#read-a-plan). Try another scope, or choose one by hand on **Next up**. |
| Choose a date | The date field is empty. Fill it in. |
