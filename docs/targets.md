# Targets

The **Targets** screen shows what is worth shooting on one night from your site, as pictures in your scope's frame: everything that stays clear of your trees and the moon for at least 90 minutes in one stretch, best first.

![On a phone, the Targets tab opens a list of targets. Tapping Save previews for offline fills each one with a picture, here a made-up one. Tapping the first score shows its five parts, and choosing the FLT 91 puts different targets at the top.](media/targets.gif)

Set your site and import your tree line first, on [Horizon and gear](horizon-and-gear.md). Until you do, the screen says which is missing and links there.

## See a night's targets

1. Open **Targets**.
2. Choose the **Scope**. It starts on the one you [set up for that night](tonight.md), or else the first.
3. **Evening of** starts at tonight. To plan another night, pick the date the evening falls on, at your site. For the night of January 8 into January 9, pick January 8. Before noon, "tonight" still means the night that began the evening before.

For example, for downtown Chicago, pick January 8, 2027: the line above the list says when it gets fully dark and when dawn begins, and the targets follow, the one with the highest score first.

## Save the pictures

1. With a connection, open **Targets**.
2. Tap **Save previews for offline**. The button says how much it will download, about 17 MB.
3. Wait for **Saved: the previews work offline.** You can use other screens meanwhile, but keep the app open.

If it says **The download stopped**, tap **Try again**: it fetches only what is missing. Until a picture is saved, an empty frame of the right shape says **Preview not saved**. If there is no **Save** button and no picture, this copy of the app was built without pictures, which [the preview maker](../tools/previews/README.md) makes.

Saving also gives the app the brightness measured for each target, which changes [scores](#see-what-makes-the-score) and which filter suits it, on every screen.

## Read a picture

- It is the whole frame of the chosen scope, so a target looks as large in it as it will in yours. It isn't turned to suit the target.
- It shows the **Filter** named under it.
- **Survey data** means it is worked out from sky survey maps, not photographed through your filter. Every picture of a line uses the same brightness scale, so a faint target looks faint.
- **Broadband image** means an ordinary color picture. Broadband filters get one, and so does a target the narrowband survey doesn't cover: below −16° declination, or too small for it. The reason is written there.
- The source and license are under each picture, and the full credits at the foot of the screen.

## Narrow the list

**Filter** keeps the targets that filter suits best, **Time available** those with at least that many hours that night, and **Type** one kind of object. On a phone, tap **Filters** to see them. They stay set while the app is open.

For example, for downtown Chicago on January 8, 2027, set **Type** to **Planetary nebula** to see only those. If nothing matches, tap **Clear filters**.

## Read a target

- **Score** is out of 100, for the chosen scope. Tap it to see [its parts](#see-what-makes-the-score), and again to close them.
- **Filter** is the one in that scope's wheel that suits the target best. Galaxies, star clusters and reflection nebulae get a broadband filter. Other nebulae get a dual-band one: the brightest for that target once the pictures are saved.
- **The bar** runs from full dark on the left to dawn on the right. The colored parts are when the target is clear. Every bar uses the same scale, so you can compare them.
- **The times** under it are on your site's clock, even if this device is set to another time zone. They are worked out in 5-minute steps.
- **Ends** says why each stretch stops:

| It says | What happens then |
| --- | --- |
| ends: trees | The target goes behind your trees, or comes within 2° of them |
| ends: too low | It drops below 30° above the horizon |
| ends: dawn | The sky starts to brighten |
| ends: moon | The moon starts to spoil it, as explained [below](#how-the-moon-counts) |

A target can have more than one stretch, such as one either side of a tall tree. All of them are shown, but at least one must reach 90 minutes. Two shorter ones don't add up.

**Mosaic** means the target is bigger than one picture through the chosen scope. It stays in the list.

## See what makes the score

| Part | Points | Full marks when |
| --- | --- | --- |
| Clear time | 30 | It is clear for 4 hours or more, counting only stretches of 90 minutes or longer |
| Fit in the frame | 25 | Its long side is 25% to 80% of the picture's short side. Smaller targets keep most of the points if they span 250 pixels. Larger ones lose points gradually, down to none at twice the short side |
| Signal in the filter | 25 | It is bright in every line the filter passes |
| Altitude | 10 | It averages 60° or more above the horizon. At 30° it gets none |
| Unfinished project | 10 | You still want more hours on it |

Until you [save the pictures](#save-the-pictures), the app has no brightness measurements, so every target says **not rated** and gets half marks for signal, 12.5 points. A broadband filter, and a target the survey doesn't cover, stay **not rated**. The app doesn't record hours yet, so every target gets the 10 points for an unfinished project.

For example, for downtown Chicago on January 8, 2027, tap the Jellyfish Nebula's score with the EdgeHD 8, then with the FLT 91. It is larger than the first scope's picture, so it gets only 2.5 of the 25 points for fitting the frame. In the second it fits well and gets all 25.

## How the moon counts

The moon takes away time, not points. A target can be good until the moon rises.

- **Broadband filters** need the moon below the horizon.
- **Dual-band filters** need the target at least 40° from the moon, but only while the moon is up and more than half lit.

For example, for downtown Chicago on January 25, 2027, the moon rises at 9:12 PM. The Triangulum Galaxy says **ends: moon** at 9:10 PM, unless your trees end it sooner, while nebulae far enough from the moon go on.

## See why a window starts and ends

![On a phone, tapping the Jellyfish Nebula opens a chart of its altitude from dark to dawn. It is clear until the curve comes down to the trees at 3:25 AM.](media/target-detail.gif)

Tap a target in the list. Its page draws the night from full dark on the left to dawn on the right, with height in degrees above the horizon. **Back to Targets** returns to the list with the same scope and date.

| On the chart | What it is |
| --- | --- |
| Curve | The target's altitude through the night |
| Thick orange stretches, on a shaded band | When it is clear to shoot, with the start and end times written beside the edges |
| Green | Your trees in whatever direction the target is at that moment. It is not a picture of one side of your yard, because the direction changes as the target moves |
| Dotted line | 2° above those trees |
| Dashed line | The lowest altitude, 30° |

The target is clear only while the curve is above both lines and the moon allows it. For example, for downtown Chicago on January 8, 2027, open the Jellyfish Nebula: the chart shows when it gets high enough, and whether your trees or dawn end its night.

Under the chart, the page says how much clear time the moon takes, if any. The curve is thin there, even above both lines.

A target's page has its own address, so you can reload it or bookmark it. A reload goes back to tonight, with the scope chosen for it.

## If the list is empty

| The screen says | What to do |
| --- | --- |
| It never gets fully dark on that date | Far from the equator, summer nights can stay in twilight. Pick another date. |
| Nothing is clear for 90 minutes in one stretch | Pick another date, further from the full moon, or check your tree line on the **Horizon** screen. |
| Choose a date | The date field is empty. Fill it in. |
| No target matches these filters | Tap **Clear filters**. |
