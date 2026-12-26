# Tonight

The **Tonight** screen plans the whole night once for each scope, suggests which one to set up, and then shows only the one you choose. The plans are alternatives: you set up one scope a night.

![On a phone, Tonight suggests a scope and shows each one's plan as bars. Marking the seeing steady changes the suggestion. Choosing "Set up FLT 91 + 0.8x" leaves only that scope's plan, with charts against the trees.](media/tonight.gif)

Set your site and import your tree line first, on [Horizon and gear](horizon-and-gear.md). Until you do, the screen says which is missing and links there.

## Choose a scope

1. Open **Tonight**. **Evening of** starts at tonight. To plan another night, pick the date the evening falls on, at your site.
2. Mark **Seeing tonight**: how steady the stars look. It starts at **Average**.
3. Read the suggestion and compare the two plans. The suggested scope is listed first.
4. Choose **Set up**, with the scope's name, for the one you will use. It needn't be the suggested one. **Change scope** brings both back.

For example, for downtown Chicago, pick January 8, 2027, then tap **Steady**, **Average** and **Poor** to see how the seeing moves the suggestion.

Your choice and the seeing are kept in this browser for that date only, so another night starts afresh. The app remembers the last seven dates you marked. They are not part of a [backup](horizon-and-gear.md#back-up-and-restore).

## Read a plan

Each target in a plan has a bar running from full dark on the left to dawn on the right, on your site's clock.

- **Pale** is when the target is clear to shoot: above your trees and 30°, with the moon not spoiling it.
- **Solid** is when the plan shoots it. The first 10 minutes of each turn go to slewing, centering and focusing.
- Under the bar are the start and end times, the filter to use, and why the turn ends: **trees**, **too low**, **dawn**, **moon**, or **next target**, when something better takes over.
- **Mosaic** means the target is bigger than one picture through that scope.

Each turn lasts at least 90 minutes. The plan is the one with the most time on high-scoring targets across the whole night, so it may not start on the best target up at dusk. [Targets](targets.md#see-what-makes-the-score) explains the score.

## How the scope is suggested

The app adds up each plan: every target's score times its minutes after setup. Then it allows for the seeing. A scope with an image scale under 1 arcsecond per pixel, such as the EdgeHD 8, shows blur first, so its total is multiplied by 1 in steady seeing, 0.9 in average and 0.6 in poor. The larger result wins. A tie goes to the scope with the larger image scale.

The line says why:

| It says | What it means |
| --- | --- |
| a stronger night than with … | Its plan totals more |
| as strong a night as with … | The two are equal |
| because the seeing counts against … | In steady seeing the other scope would win |
| because the moon costs … more | With no moon the other scope would win |
| because the moon leaves … nothing to plan | The other scope has targets only when the moon is left out |
| with nothing to plan for … | The other scope has no target on that night |

The app doesn't record collected hours yet, so it can't prefer a target that is close to finished.

## After choosing

The screen shows that scope only, with the hours of full dark, when the moon is up and how much of it is lit, and a chart for each target:

| On the chart | What it is |
| --- | --- |
| Solid line | The target's height above the horizon, thick and orange while the plan shoots it |
| Green | Your trees in whatever direction the target is at that moment |
| Dashed line | The lowest altitude, 30° |
| Dotted line | The moon's height, while it is up |

Tap a target's name for its [larger chart](targets.md#see-why-a-window-starts-and-ends). **Targets** also starts on the scope you chose.

## If there is no plan

| The screen says | What to do |
| --- | --- |
| It never gets fully dark on that date | Far from the equator, summer nights can stay in twilight. Pick another date. |
| Nothing to plan | No target is clear of your trees and the moon for 90 minutes in one stretch. Pick another date, further from the full moon, or check your tree line on the **Horizon** screen. |
| Choose a date | The date field is empty. Fill it in. |
