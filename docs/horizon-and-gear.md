# Horizon and gear

The **Horizon** screen holds your site, which is where you observe from, and your tree lines, also called masks: how high the trees reach in every direction from your imaging spot. You can import one, [trace it with your phone](#trace-a-tree-line-with-your-phone) or [draw it yourself](#edit-or-draw-a-tree-line), and [save it as a file](#save-a-tree-line-as-a-file). It is also where you describe your [scopes, cameras and filters](#scopes-and-filters), imports the hours you have collected, lets an AI agent use the app if you want one, and backs up your settings.

## Set your site

![On the Horizon screen, the example site Chicago is typed in, the ± button makes the longitude negative, and Save shows the saved site above the form.](media/set-site.gif)

1. Open **Horizon**. **Site** is at the top.
2. Fill in every field, then choose **Save**. For example, for downtown Chicago:

| Field | What to type | Example |
| --- | --- | --- |
| Name | Anything that tells you which place this is | Chicago |
| Latitude | Degrees, from -90 to 90. South is negative. | 41.88 |
| Longitude | Degrees, from -180 to 180. West is negative. | -87.63 |
| Elevation | Meters above sea level, from -500 to 9000. Feet times 0.3048 gives meters. | 182 |
| Time zone | A time zone name. It starts as this device's time zone. | America/Chicago |

The **±** button adds or removes the minus sign, for phone keypads that don't have one.

**Use this device's location** fills in latitude, longitude and time zone, and elevation if the device reports it. Check them, give the site a name, and choose **Save**. Nothing is kept until you do. The device's elevation can be tens of meters off.

The site is saved in this browser on this device. The app sends it nowhere unless you turn on the [forecast](targets.md#use-a-cloud-and-temperature-forecast), which sends it rounded to about 10 km. An [AI agent](#let-an-ai-agent-use-the-app), if you let one in, can work out roughly where it is. To keep a copy, [back it up](#back-up-and-restore). Saving it also asks the browser to [keep your data](offline.md#keep-what-you-saved), and a line under the form says whether it agreed.

If a field is wrong, a message under it says why, and nothing is saved. If you refuse location permission, or the device can't find where it is, a message says so and the fields stay as they were.

## Import your tree line

ZenithQueue reads horizons from Observer Pro, and the horizon files that Stellarium, N.I.N.A. and Telescopius use. Observer Pro's maker didn't make or endorse ZenithQueue.

![The Tonight screen's "Import your horizon mask" link opens the Horizon screen. After choosing a file with "Import mask", a chart of the example yard's trees appears.](media/import-mask.gif)

1. Get your horizon file and save it on this device:

| From | Choose |
| --- | --- |
| Observer Pro | The `.hzn` file or the PNG you shared from it. Use the `.hzn` file if you can, because it holds the exact heights. |
| N.I.N.A. | The `.hrz` file that N.I.N.A. uses as its horizon |
| Stellarium | The horizon text file in your landscape's folder, **together with** its `landscape.ini`. Select both at once. |
| Telescopius | The "AZ ALT" text you gave it for your location, saved as a text file |

2. In ZenithQueue, open **Horizon** and choose **Import mask**.
3. Choose the file. Your tree line appears, named after the file, and a line under the button says what the file was read as.

The mask is saved in this browser on this device, and the app never sends it. An [AI agent](#let-an-ai-agent-use-the-app), if you let one in, can get a hint of it from your plans. For another browser or device, import it again or [restore a backup](#back-up-and-restore).

### Horizon text files

A horizon text file has one point to a line: the direction, then the height of the trees, both in degrees. Direction is clockwise from north, so east is 90. For example:

```
# Lines starting with # or ; are ignored
0 12
90 25.5
200 8
```

The two numbers can be apart by spaces, tabs, a comma or a semicolon. A direction of 360 or more, or below 0, is turned into the same compass direction.

N.I.N.A., Stellarium and Telescopius write these lines alike, so a plain text file is read as "direction and altitude pairs" without naming one. The name `.hrz` marks it as N.I.N.A.'s.

A text file is refused if every number in both columns is from -90 to 90, because it could as well be height first. Observer Pro's `.hzn` files aren't affected. Add a point with a direction past 90, or for Stellarium choose its `landscape.ini` too, which says which way round it is.

### Stellarium landscapes

With `landscape.ini`, the app follows its `polygonal_angle_rotatez` and `polygonal_horizon_list_mode`, so lines that are turned, in radians or gradians, or give the angle down from straight up all read correctly. A landscape that is only a picture has no horizon line to import. A zip isn't opened: unzip it first, then choose the two files.

## Keep several masks

![Under "Tree line", importing "Bare branches" adds it beside "Example yard". Choosing "Example yard" again puts it back in use, and the Tonight screen names it.](media/switch-masks.gif)

You can keep more than one, such as summer leaves and bare winter branches. Each **Import mask** adds another and puts it in use. The list above the chart shows them all.

- **Switch:** choose a mask in the list. The chart, **Targets** and **Tonight** use it until you choose another. Nothing needs importing again.
- **Rename:** choose **Rename**, type the new name and choose **Save**. Two masks can't share a name, and capital letters don't make a name different.
- **Remove:** choose **Remove** beside the mask, then **Remove** again to confirm. If it was in use, another takes its place. To get it back, import it again or restore a backup that holds it.
- **The same name again:** if you import a file whose name a mask already has, choose **Replace it** to update that mask, **Keep both** to save the new one with a number, such as "Back fence 2", or **Cancel**.

## Read the chart

The chart draws the mask in use.

- **Left to right** is compass direction. North (N) is at both ends and south (S) is in the middle.
- **Bottom to top** is height above the horizon, from 0° at the horizon to 90° straight up.
- **Green** is trees. A target is hidden while it is inside the green.

**Highest trees** gives the tallest point. In the example, "43° at 238°" means trees reach 43° above the horizon in the southwest. The second number is degrees clockwise from north, so east is 90°, south is 180° and west is 270°.

## Edit or draw a tree line

![On a phone, "Start with an open horizon" shows a flat chart. A point is dragged up to the trees, a tap on the line adds another, and Save puts the new tree line in the list.](media/edit-mask.gif)

To correct a mask, choose **Edit** under its chart. With no mask yet, choose **Start with an open horizon** instead: it begins with no trees and a point every 45°. Set each height to the true top of the trees. Plans already keep targets 2° above it, so don't add a margin yourself.

- **Move a point:** drag it. The line above the chart shows its direction, in degrees clockwise from north, and its height in degrees above the horizon. A point stops 1° short of the ones beside it.
- **Add a point:** tap the line.
- **Type it in:** enter **Direction** (0 to 360) and **Altitude** (0 to 90), then choose **Add point**, or **Set point** to change the selected one. For example, direction 135 and altitude 32 puts trees 32° high in the southeast.
- **Remove a point:** select it, then choose **Remove point**. A mask keeps at least one.
- **On a phone:** the chart shows 90° at a time. Swipe across it, or use the arrow buttons beside the degrees, to turn.
- **With a keyboard:** press Tab to reach a point. Arrow keys move it by 1°, or 5° with Shift, and Delete removes it.

**Undo** takes back the last change. **Save** keeps the tree line, and **Cancel** drops every change. Leaving the screen drops them too. A new mask is named "Tree line", and you can [rename](#keep-several-masks) it.

A mask with more than 72 points, such as one with a point at every degree, has too many to drag. The editor shows fewer, within 0.5° of the original, and says how many. If you save a change, the mask keeps only those. If you change nothing, **Save** leaves the mask as it was.

## Save a tree line as a file

![On a phone, "Save as a file" under the chart of the example yard downloads a file, and a line under the button says "Saved Example yard.hzn". The mask is removed, and importing that file brings the same chart back.](media/save-mask.gif)

To move a tree line to another device or app, save it as a horizon file. It works for any saved mask, whether you imported, drew or traced it.

1. Open **Horizon**. If you [keep several masks](#keep-several-masks), choose the one to save.
2. Under its chart, choose **Save as a file**. A phone or tablet opens its share sheet, where it can; anything else downloads the file.
3. A line under the button confirms it. For example, a mask named "Back fence" is saved as `Back fence.hzn`. A character that a file name can't hold, such as `/` or `:`, becomes `-`.

The file is a `.hzn` horizon file: one `direction,altitude` pair per line, both in degrees. Direction is clockwise from north, so east is 90, and altitude is the height of the trees above the horizon. For example, `135,32.5` is trees 32.5° high in the southeast. It doesn't record whether a traced mask's north [came from the compass](#what-north-from-the-compass-means).

| To use it in | What to do |
| --- | --- |
| ZenithQueue on another device | [Import it](#import-your-tree-line) with **Import mask**. The new mask takes the file's name. |
| Observer Pro | `.hzn` is the format it shares horizons in. Loading a file made by ZenithQueue into it hasn't been tried. |
| SkySafari | SkySafari takes a picture of the horizon, not a `.hzn` file. [Observer Pro's maker describes](http://observer.pro/blog/2019/8/20/using-observer-pro-horizons-in-skysafari) how to make one from Observer Pro. |

**The file holds your tree line.** It is made on your device and goes only where you send it. It is not a [backup](#back-up-and-restore): it holds one mask and nothing else, and saving it doesn't count as backing up.

## Trace a tree line with your phone

![On a phone, "Trace with this phone" opens a camera view of a drawn yard, not a real one. The phone turns all the way round while an orange line follows the treetops and a small chart fills in. "Finish" saves the tree line and shows its chart. Sped up.](media/trace.gif)

With no horizon file, stand at your telescope, hold your phone up and turn slowly on the spot. The app looks for where the sky stops in the camera's picture and draws the tree line as you go.

**It works in daylight**, clear or cloudy. You don't need the moon or a star. Heights come from the phone's tilt and directions from its compass, which the app corrects from magnetic to true north for your site.

You need a phone or tablet with a camera and motion sensors, the app open at its `https` address, and a [saved site](#set-your-site). A laptop doesn't show the button. It has been tried on one iPhone, by day, among roofs and bare winter trees. Check the line it draws, and compare the result with what you see. If it goes wrong, you can [record a trace](#record-a-trace-that-goes-wrong).

This is with the phone in your hand. With a tripod and a phone clamp, see [Trace from a tripod](#trace-from-a-tripod).

1. Open **Horizon** and choose **Trace with this phone**, then **In my hand**. Allow the motion sensors and the camera if the browser asks. The picture is measured on the phone and dropped. It is never sent, and never saved unless you choose to record.
2. If it says **Hold the phone flat and still, screen up, for 2 seconds**, do that, away from metal. When it says **North found. Raise the phone**, hold the phone up.
3. Turn slowly, all the way round, keeping the skyline near the middle line. A full turn takes at least 25 seconds, and 40 is better. In the first 10 to 20 of them the app also works out how wide your camera sees, from the turning itself, and then puts right what it had already drawn. "Slow down" means it has added nothing to the line for a second. A jolt of the hand does no harm.
4. Watch the line on the picture. **Solid** is what will be saved. **White dashes** are what it sees but hasn't kept yet. In the chart below, hatching marks the directions still missing. To fill or redo a stretch, turn back over it.
5. Choose **Finish**. If more than 10° is missing, it says where, such as "Nothing between 80° and 190°". **Keep going** goes back, and **Finish anyway** runs the line straight across.
6. If the moon or a bright star is well placed, you can [check north](#check-north-if-you-like) on it. **Skip** saves the trace as it is, and by day there is often nothing to answer here.

For example, a full turn in a made-up yard in Chicago is saved as "Traced tree line", or "Traced tree line 2" if you have one, and put in use. A line under the buttons says "Traced 360° of the skyline automatically, and ready to use. North is from the compass." You can [rename](#keep-several-masks) it, or choose [Edit](#edit-or-draw-a-tree-line) to correct its points.

**Never point the camera at the sun.** "Keep the sun out of the picture" appears when the crosshair is within 15° of it, or when glare spoils the picture. Trace that part when the sun has moved.

### Trace from a tripod

![On a phone, "On a tripod" leads through a drawn yard, not a real one, one step at a time: a bubble until the phone is level, a bar that fills as the head tilts, an arrow until it points north, then a ring that fills as it turns all the way round. "On the spot" closes the turn, and the tree line's chart appears. Sped up.](media/trace-tripod.gif)

On a tripod the picture is steadier and the compass can be checked against itself at the end of the turn. You need a head that turns and tilts, and a phone clamp. Clamp the phone upright or on its side; both work. **This hasn't been tried on a real phone or tripod yet**, only in a browser with a made-up yard.

Open **Horizon**, choose **Trace with this phone**, then **On a tripod**. Each step says what to do in one line, with a number, a bubble, an arrow or a ring beside it.

1. **Find north.** If it says **Hold the phone flat and still, screen up**, do that for 2 seconds before you clamp it. An iPhone is expected to need this, and can't do it once clamped.
2. **Clamp the phone**, camera facing out, and choose **Clamped**. Leave the app open from here on.
3. **Level it.** Turn the phone in its clamp until it says **Level**, which is within 1°. Turn the head a quarter turn. If the bubble moves, level the tripod's legs, not the clamp. When it says **It stays level**, choose **Next**.
4. **Set the tilt.** Face your tallest trees, where their tops are fairly even, and stop turning. Tilt the head slowly up and down until the bar is full, about 15°. That measures how wide your camera sees. Then tilt until it says **Lock the tilt here**, lock it, and choose **Locked**.
5. **Point north.** Follow the arrow, such as "Turn left 37°". When it says **Pointing north**, remember what the upright line is on, such as a branch or a chimney, and choose **Start sweep**.
6. **Sweep.** Turn the head slowly to the right, all the way round, in no less than 40 seconds. The ring fills as you go.
7. **Come back to your spot.** When it says **Stop on your spot**, put the upright line on what you remembered, even if the compass now says otherwise, and choose **On the spot**. The rest is as with the phone in your hand.

For example, in a made-up yard where the compass drifted 4° over the turn, a full round is saved with "Traced 360° of the skyline automatically, and ready to use. The compass drifted 4° during the sweep. It has been spread back over the turn."

**What leveling does.** It keeps the skyline at the same height in the picture as the head turns. It doesn't make heights more exact, since the app reads the phone's lean and tilt for every picture. So if yours won't quite level, choose **Go on anyway**.

**What pointing north does.** It gives the turn a start and an end. Directions still come from the compass. If the arrow won't settle, which a steel tripod may cause, choose **Start anyway** and remember that spot instead.

| It says | What to do |
| --- | --- |
| The compass moved 14° | More than 10° is too much to spread over the turn. **Trace again**, away from metal if you can. **Keep it** leaves the line as it was found. |
| Some trees are above the picture | Choose **Go round again**. An arrow leads you to them. Tilt up, lock, turn back to your spot and go round once more. The second round adds to the first. Below the picture, it is the same but tilting down. |
| North was lost | The app was left or the screen locked, on a phone that finds north lying flat. **Start over**, or keep what you have with **Finish with what it has**. Other phones carry on by themselves. |

To put a wrong stretch right, choose **Pause**, unlock the tilt and [mark along it](#if-the-line-is-wrong). To mark the whole line yourself, such as after dark, choose **Mark by hand** when you set the tilt.

### If the line is wrong

The app can draw a confident line in the wrong place, mostly along a wall or roof nearly the color of the sky. Glare and broken cloud can mislead it too, or leave a gap. Over a bare tree it runs along the top of the twigs, since they spoil a picture as well, and steps over a single branch or wire. To put a stretch right:

1. Choose **Pause**. The app stops adding to the line.
2. Put the crosshair on the true skyline at one end of the stretch and choose **Mark**, or tap the picture.
3. Mark it again at each corner, and at the other end. Marks up to 30° apart replace everything between them. For example, 3 marks along a roof from 100° to 130° give it a straight top.
4. Choose **Resume** and go on turning. Marks stay, even if you sweep over them again. **Undo last** takes one back.

A mark made without pausing replaces only what is within 1° of it.

It does best with an even sky, the sun behind you, and the skyline near the middle line.

### Mark by hand

Mark the treetops yourself where the app can't see them, such as after dark. When the picture is too dark, it says so and changes to this by itself. You can also choose **Pause** and [mark along the line](#if-the-line-is-wrong) at any time.

1. Put the crosshair on a treetop and choose **Mark**, or tap the picture. The line under the picture reads out where you are pointing, such as "Direction 143° (southeast), 32° high". Direction is in degrees clockwise from true north, and height in degrees above the horizon.
2. Turn all the way round, marking wherever the skyline changes, low places too. Mark the true tops: plans already keep targets 2° above them. Marking a direction again replaces the mark within 1° of it.
3. From 3 marks on, choose **Finish**. It lists any stretch over 30° with no mark.

**Sweep** lets the app look for the skyline again, and keeps your marks.

Whether the camera shows treetops after dark isn't known yet. Dusk suits best if you also want to check north on a star.

### How close it gets

In tests with a drawn yard, the saved line was within 1° of the true one all the way round, and about a quarter of a degree out on average. A real phone adds its own errors:

- **The compass** can be several degrees off, which turns the whole line.
- **The picture lags** behind the motion sensors. The app allows for 35 thousandths of a second, which was measured on one iPhone. If yours lags a tenth of a second more than that, a turn at 8° a second moves the line about 1° in the direction you turn. Turning more slowly makes this smaller.
- **The far edges of the picture** are measured less exactly, so keep the skyline near the middle line.

On a tripod the tilt is locked, so the skyline is often far from the middle, and the line leans harder on how well the picture was measured. That is why the head tilts further than your hand does. In the drawn yard, with trees from 5° to 45° high and one tilt, the line was still within 1°. The app assumes the compass drifts evenly over the turn. If it jumps instead, some of the line stays out by up to that jump.

### Record a trace that goes wrong

A recording keeps what the camera and sensors gave the app, so that you can find out later why a line came out wrong.

1. Choose **Trace with this phone**, and check **Record this trace, to find out what went wrong**. It is off each time.
2. Trace as usual. The top of the screen says **Recording**.
3. Choose **Finish**, or **Cancel** if the trace is no good. Then choose **Save recording**. If the browser won't save the files together, each gets its own button. Save them all.

A recording is a `.json` file with the readings, and a video. If you left the app and came back, there is a video for each part.

| In the files | Not in the files |
| --- | --- |
| The camera's video, and two small pictures a second just as the app measured them | Sound |
| Every heading, height and tilt, and the skyline found in each picture | Your site's name and coordinates |
| Every button you chose, and why a picture wasn't used | The check on the moon or a star. Recording stops before it, because where one is, and when, gives away your location. |

**The files show your yard and hold its tree line**, and the compass correction in them hints at your region. They stay in the app until you save them, and the app never sends them. An unsaved recording is lost when you choose **Drop it** or close the app.

It stops at 5 minutes or 200 MB, and the trace goes on. If the browser can't record video, you still get the readings and small pictures.

### Leaving a trace

**Cancel** drops the trace, after asking if there is anything to lose. You can still save its [recording](#record-a-trace-that-goes-wrong), if you made one. Leaving the screen drops it too, without asking. If you only switch to another app, the camera stops, and what you have so far is still there when you come back.

### What "North from the compass" means

This line under a mask's chart says how its directions were found. The mask is complete, and plans use it like any other. A phone's compass can be several degrees off near metal, such as a car, a fence or the telescope's mount, so step away from them if you can. On a phone, **Check north** beside it lets you [check it later](#check-north-later).

### Check north, if you like

At the end of a trace, the app lists what is up and clear of your trees, such as "Moon: southeast, 35° high". Choose one, center it in the crosshair and choose **Mark**. The app says how far that turns the whole line, such as "Turned 4° clockwise and raised 0.6° to match the moon." **Save** keeps it, and **Mark it again** has another try. If it asks "Is it the right star?", the line would move a long way, so make sure you pointed at the one you chose.

### Check north later

This is optional too. A traced mask that still says **North from the compass** can be checked on another night, without tracing again.

1. Stand where you traced it, choose the mask under **Horizon**, and choose **Check north** beside that line.
2. Choose **Start**, and allow the motion sensors and the camera if the browser asks. If asked, hold the phone flat and still to find north.
3. Choose the moon or a star from the list, center it in the crosshair and choose **Mark**.
4. The app says how far that turns the line, such as "Turned 4° clockwise and raised 0.6° to match the moon." Choose **Save**, or **Cancel** to leave the mask as it was.

After **Save**, the mask keeps its name, the chart shows the turned line, and "North from the compass" is gone. The app reminds you to [back up](#back-up-and-restore). Restoring a backup made before the check brings back the line as it was.

The check turns whatever the mask holds now, including points you have since edited. **Replace it** on an imported file of the same name takes the imported directions as they are, so there is nothing to check.

If nothing can be used, tapping **Check north** says why, such as "The moon isn’t well placed now. Stars can be used once it is dark."

A later check is less certain than one at the end of the same trace, because the compass is read on two occasions and may not repeat exactly. How well it repeats on a real phone isn't known.

### If the trace won't start

| The message says | What to do |
| --- | --- |
| Set your site first | Choose **Trace with this phone** and the app takes you to **Site**. Fill it in, then choose **Trace with this phone** again. That saves the site, as **Save** does, and starts the trace. If a field is missing or wrong, the app takes you to it and says why. Each browser, and on an iPhone the installed app, keeps its own site, so it is missing on a new phone even if your computer has it. [A backup](#back-up-and-restore) brings the site and tree lines over. |
| Tracing needs a secure page | Open the app at its `https` address. |
| The motion sensors, or the camera, were not allowed | Allow them for this site in the browser's settings, then choose **Try again**. |
| The motion sensors are sending nothing | The same. If that doesn't help, try another browser. |
| This device doesn't say which way it faces | It has no compass the browser can use. Try another phone. |

Without a trace, you can still [import a mask](#import-your-tree-line) or [draw one](#edit-or-draw-a-tree-line).

## If the file won't import

![On a phone, choosing a text file of notes shows a red "Couldn't import" message under the button. Choosing the .hzn file then imports the tree line.](media/import-error.gif)

A message under the button says what went wrong, and any masks you already had stay as they were.

| The message says | What to do |
| --- | --- |
| Line 1 (or another number) is not a direction and an altitude | This isn't a horizon file, or it has been edited. A header row such as `az,alt` must start with `#`. |
| Line 1 (or another number) is not a "direction,altitude" pair | The same, for a `.hzn` file. Share it from Observer Pro again. |
| Line 1 (or another number) has an altitude past 90° | The height may be first. Swap the columns, so the direction is first. |
| Both columns stay within 90 | The file could be either way round. See [Horizon text files](#horizon-text-files). |
| The file has no horizon points | The file is empty. Export or share it again. |
| Can't open a zip | Unzip it, then choose the horizon file and its `landscape.ini`. |
| A landscape.ini holds only settings | Choose the horizon file it names at the same time. |
| Choose one horizon file, or a Stellarium horizon file with its landscape.ini | Choose one mask at a time. |
| The landscape.ini describes no horizon line | It is a picture landscape. Use another horizon file. |
| Anything else, for a PNG | The browser couldn't read the image. Share it again, or use the `.hzn` file. |

## Import collected hours

![On a phone, "Import hours" under Collected hours takes a file and says two targets were updated. The Little Dumbbell Nebula's page then shows 4.5 hours by filter, and typing a goal of 10 shows 5.5 hours to go.](media/hours.gif)

A script on your Mac reads your images and counts the hours on each target in each filter, so you keep no log. It needs [Node.js](https://nodejs.org) and this project's code, set up with `npm install`. A web page can't read the ASIAIR's network share, which is why this is a separate step.

1. In a terminal, in the project's folder, run the script on the folder that holds your images, such as an ASIAIR's share. The quotes matter if the path has a space:

   ```sh
   npm run progress -- "/Volumes/ASIAIR/My images"
   ```

2. Read what it prints: hours by target and filter, then names it couldn't match and files it skipped. It writes `zenithqueue-progress.json` in the folder you ran it from. Add `--out ~/Documents/hours.json` to put it somewhere else, such as a synced folder.
3. Get that file to the device, open **Horizon** there, choose **Import hours** and pick the file. On a phone it can come from the Files app. The app says how many targets were updated and when the file was made.

The script only reads your images, and only their headers. The file holds no site coordinates, but it does list when each picture was taken.

**Each import replaces the hours before**, so importing the same file twice is safe, and you run the script on everything you want counted, not only on new nights. Hours stay on this device and are not in a [backup](#back-up-and-restore): import the file on each device. Goals are in the backup.

The file also shows how long setup and dithering took, for [Measured times](#measured-times).

How it counts:

- A light frame counts for its exposure time. Darks, flats, bias frames, stacked images and `Preview_` files are skipped.
- A frame that appears in two places counts once.
- A target is matched by any of its names, ignoring capitals, spaces and punctuation: `M 76`, `m76` and `NGC650` are one. A mosaic panel such as `M 42_1-1` isn't matched.
- A file needs a `.fit`, `.fits` or `.fts` ending.
- Hours are listed by the filter named in the FITS header. For a filter of your own, give it the same name in **Horizon** as in the camera's controller, with or without the maker's (the first word). Capitals, spaces and punctuation don't matter. The script knows only the example filters, so it prints your name as written, and the app lists those hours under your filter.

| It says | What to do |
| --- | --- |
| Names that match no target | Rename the object in your FITS headers, or leave those hours out. The name has to be a whole name from **Targets**. |
| No light frames found. Nothing was written. | Check the folder. |
| Some files couldn't be read | The share may have dropped. Run it again. |
| This isn't a ZenithQueue hours file | In the app, pick the file the script wrote, not a backup. |

## Measured times

The frame counts on [Tonight](tonight.md#copy-the-plan-to-the-asiair) allow for time the camera isn't exposing. Each allowance starts as a guess. After you [import your hours](#import-collected-hours), the app measures it from when each frame began, and shows it beside the guess with the number of nights it comes from.

| Time | Guess | Measured from |
| --- | --- | --- |
| Setup at each new target | 10 min | The gap between the last frame of one target and the first of the next |
| Dithering and downloads, after each frame | 8% of the exposure | The gap between two frames of one target, in seconds |
| Each refocus | The time you give each scope, 3 min in the example | Much longer gaps within one target, less the usual gap |

- A measured time replaces the guess once it comes from **3 nights**. Tap **Use the guess** to go back, and clear it to use the measured time again. That choice is in your [backup](#back-up-and-restore).
- Gaps over 30 minutes are taken as clouds or a break and ignored. A planned wait shorter than that counts as setup.
- The longest pause on a target in one go may be the meridian flip, so it isn't counted as a refocus. If the rest are too few, too common or too different, the app says no refocus could be told apart, and the guess stays.
- The latest 30 nights in the file are used, for all scopes together, since the file doesn't say which scope took a frame.
- If you imported a file before the app measured times, import it again.

These change only the frame counts. The planner still allows 10 minutes for each change of target.

For example, if your last frame of one target ends at 9:00 PM and the next target's first begins at 9:14 PM on most nights, setup is measured as 14 minutes, and each count makes room for it.

## Astrospheric key

If you are an Astrospheric Professional member, open **Use my Astrospheric Pro key** under **Forecast** to save or remove your key. It is the same key box as under the forecast's tick box. You can save a key here before turning the forecast on, and nothing is sent until you do. See [Use your own Astrospheric key](targets.md#use-your-own-astrospheric-key) for what it does and what it sends.

## Let an AI agent use the app

![On a phone, "Let an AI agent use this app" is ticked under "AI agents". An agent then adds a scope, a notice says so, and Undo takes it back.](media/ai-agent.gif)

An AI agent that works in your browser can set the app up and plan a night for you, using tools the app offers it. For example: "Set me up with an 80 mm f/6 and an ASI533, then plan Saturday from Chicago."

This needs a browser with [WebMCP](https://developer.chrome.com/docs/ai/webmcp), which is still a trial, and an agent that uses it. In Chrome, turn on `chrome://flags/#enable-webmcp-testing` and restart. The app was tried in Chrome 159. In any other browser the **AI agents** section doesn't show, and everything else works the same.

1. Open **Horizon** and find **AI agents**, above **Backup**.
2. Tick **Let an AI agent use this app**. It is off until you do, and is saved on this device only. It isn't in a [backup](#back-up-and-restore).
3. Ask the agent for what you want. Keep the app open: the tools are part of the page.

| It can | It can't |
| --- | --- |
| See your scopes and filters, and whether a site and a tree line are saved | Read your position, elevation, site name or tree line with a tool |
| Save your site, and add or change a scope or filter, with the same checks as the forms | Add a tree line, or delete anything |
| Read a night's plan for each scope, and the scope the app suggests | Turn on the [forecast](targets.md#use-a-cloud-and-temperature-forecast) |
| Mark a night's seeing, and choose its scope | Copy the plan to the ASIAIR, or change **Next up** |

The app also tells the agent where to look up cloud, seeing and transparency, and how to use them. It is told to ask you for the nearest town, since the app won't say where the site is. The agent asks those services itself, so what it sends them is up to the agent.

**What it can learn:** what an agent reads may go to the company that runs it. No tool gives it your position or tree line, but it can read when each night gets dark and when each target starts and ends. From those it can work out roughly where you are, to about 10 km from one night and about 1 km from many, and get a hint of your trees. An agent that can read the page itself may also see what is on screen, such as the position under **Site**.

**Every change shows a notice** on whatever screen is open, such as **An agent added the scope 80 mm f/6**. **Undo** takes back that change and nothing else, then offers the one before it. **Dismiss** keeps them all. Undo goes away once you change the same thing yourself, or reload.

To stop, clear the box. The tools go at once, in every window of the app. If it says **This browser wouldn’t take some of the tools**, turn it off and on again.

## Back up and restore

![On a phone, "Export settings" under Backup saves a file and shows the date of the backup. Choosing it with "Restore from a file" lists the site Chicago and the example tree line, and "Replace my settings" brings them back.](media/backup.gif)

Your settings are saved only in this browser, which can clear them. One file holds them all, including your scopes and filters, and the [camera angles](targets.md#frame-it) and [hour goals](targets.md#hours-and-goals) you set, and whether you use the [forecast](targets.md#use-a-cloud-and-temperature-forecast), but not [your own images](targets.md#keep-your-own-images-beside-it), your [Astrospheric key](targets.md#use-your-own-astrospheric-key) or whether an [AI agent](#let-an-ai-agent-use-the-app) may use the app. With it you can get them back or move them to another device. **Backup** is at the bottom of the **Horizon** screen.

**The file holds your site's location and your tree lines.** Keep it somewhere private.

This is a different file from a [tree line saved as a file](#save-a-tree-line-as-a-file), which holds one mask for another app or device, and from a [gear file](#save-and-load-gear), which holds only scopes and filters.

To export:

1. Choose **Export settings**. A phone or tablet opens its share sheet, where it can; anything else downloads the file.
2. Keep the file. It is named for the day, such as `zenithqueue-2027-01-08.zenithqueue.json`.

After you change your site, tree lines, scopes or filters, switch masks, or turn the forecast on or off, a reminder reads **Not backed up since your last change**, with its own **Export settings** button. It shows on every screen except **Next up**, until you export. **Last backup** under **Backup** shows the date of the last one. The app can't tell whether you kept the file.

To restore, on this device or another:

1. Open **Horizon**, go to **Backup** and choose **Restore from a file**.
2. Choose your `.zenithqueue.json` file. The app lists what is in it, such as "Site: Chicago", the name of each tree line, and your scopes and filters.
3. Choose **Replace my settings** to replace everything saved on this device, or **Cancel** to change nothing. A mask, scope or filter that isn't in the file is removed.

If the file has the [cloud and temperature forecast](targets.md#use-a-cloud-and-temperature-forecast) on and this device doesn't, the app asks before turning it on here. Tick **Use a cloud and temperature forecast on this device too** to agree. Left unticked, everything else is restored and nothing is sent. If only the seeing is new to this device, it asks about that alone. A backup from before the app had seeing never turns it on without asking. If an [Astrospheric key](targets.md#use-your-own-astrospheric-key) is already saved on this device, the question says that turning the forecast on uses it.

A backup made before the app kept several masks still restores, with its one tree line. Older backups that don't mention scopes or filters were made with the [example gear](#load-the-example-gear), and restore it. A newer backup can't be restored by an older copy of the app, which asks you to update it.

A file that can't be restored changes nothing:

| The message says | What to do |
| --- | --- |
| This file holds only scopes and filters | It is a [gear file](#save-and-load-gear). Choose **Load gear from a file**, under **Filter wheel**. |
| This isn't a ZenithQueue backup | Choose a file that ends in `.zenithqueue.json`. |
| This backup was made by a newer version of ZenithQueue | Update the app on this device, then restore again. |
| This backup is damaged | The file has been edited or is incomplete. Use another backup. |

## Scopes and filters

The app starts with no scopes and no filters, so describe your own: [add a scope](#scopes) and [the filters in your wheel](#filter-wheel), [load a gear file](#save-and-load-gear), or [load the example gear](#load-the-example-gear) and change it to match yours. Frames, scores, plans, frame counts and the ASIAIR checklist all follow.

Until there is a scope and a filter, **Tonight**, **Targets** and **Next up** say which is missing and link here. A target's own page needs only a scope.

If you used the app before it started empty, your gear is still there after the update, including the example gear if you never changed it.

### Scopes

![Under "Scopes", editing the EdgeHD 8 and typing a 0.7 reducer changes the frame shown below the form. After "Save", the list shows the new focal length and frame.](media/edit-scope.gif)

Each scope is listed with its focal length and focal ratio, its **frame**, which is the width and height of one picture in arcminutes (the full moon is about 30 across), and its **image scale**, how much sky each pixel covers in arcseconds.

1. Under **Scopes**, choose **Edit** beside a scope, **Copy** to start from one, or **Add a scope**.
2. Fill in the fields. The frame and image scale below update as you type.

| Field | What to type |
| --- | --- |
| Name | What you call this setup |
| Focal length, mm | The scope's own focal length |
| Reducer or Barlow | What it multiplies the focal length by, such as 0.8 for a reducer or 2 for a Barlow. 1 is none. |
| Aperture, mm | The width of the lens or mirror |
| Camera | The camera's name |
| Sensor width and height, pixels | From the camera's specifications, the longer side as the width |
| Pixel size, µm | From the camera's specifications |
| Minimum altitude, degrees | From 30 to 89. Nothing lower above the horizon is planned. |
| Refocus for each drop of, °C | How much cooling calls for a refocus |
| Each refocus takes, minutes | 0 to 120 |

3. Choose **Save**. A message under a field says what is wrong with it.

For example, an 8-inch scope of 2032 mm with a 0.7 reducer is saved as 1422.4 mm. Editing it later shows 1422.4 with a multiplier of 1.

**Remove** says first what uses the scope, such as the nights it was chosen for and camera angles saved for it. The last scope can't be removed.

### Filter wheel

![In the "New filter" form, a filter named "Narrow Ha" that passes Ha is saved to the end of the wheel. The up button moves it one slot earlier.](media/filter-wheel.gif)

The list is in slot order, and every scope uses it. When two filters suit a target equally, the earlier one is picked.

- **Add a filter** asks for its name and the light it passes: **All colors (broadband)**, or any of Ha, Hb, OIII and SII. A filter that passes nothing, such as a dark filter, is fine and is never picked for a target.
- **Edit** and **Copy** change one or start from it. The arrows move it up or down a slot.
- **Remove** says first how many targets it is picked for, and how many would be left with no filter that suits them.

If no filter lets light through, a message says so, and **Targets** and **Tonight** have nothing to show.

### Preview pictures and your own gear

The preview pictures were made for the example gear. A scope of your own borrows a picture that holds its whole frame, and a line marks the frame on it. A filter of your own borrows the picture of an example filter that passes the same light. When nothing fits, such as a frame wider than every picture, or a filter for Ha alone, the box says **No preview**.

### Save and load gear

![On a phone, the Horizon screen says no scope and no filter is set up. After choosing a file with "Load gear from a file", a line says which scopes and filters were loaded, and the scopes are listed.](media/load-gear.gif)

A gear file holds your scopes and filters and nothing else: no site and no tree lines, so it is safe to share. Use it to bring your gear to another device, or back after trying something else.

- **Save:** choose **Save gear to a file**, under **Filter wheel**. It is offered once there is a scope or filter. The file is named `zenithqueue-gear.json`. Saving it doesn't count as [backing up](#back-up-and-restore).
- **Load:** choose **Load gear from a file** and pick the file. With no gear yet, it loads at once. Otherwise the app lists what is in the file and asks. **Replace my gear** replaces every scope and filter with those in the file, and **Cancel** changes nothing. Your site, tree lines, goals and camera angles stay.

For example, [`edgehd8-flt91-gear.json`](../examples/edgehd8-flt91-gear.json) holds an EdgeHD 8 and an FLT 91 with a 0.8x reducer, both with an ASI2600MC Pro, and a wheel of five filters. On GitHub, open it and choose **Download raw file**, then load it.

A file that can't be loaded changes nothing:

| The message says | What to do |
| --- | --- |
| This is a full backup | It holds a site and tree lines too. [Restore it](#back-up-and-restore) under **Backup** instead. |
| This isn't a ZenithQueue gear file | Choose a file saved with **Save gear to a file**. |
| This gear file was made by a newer version of ZenithQueue | Update the app on this device, then load it again. |
| A scope or filter can't be used, or two have the same id | The file has been edited. Correct the one it names, or save the file again. |
| This gear file is damaged, or holds no scopes or filters | The file has been edited or is incomplete. Save it again. |

### Load the example gear

**Load example gear**, under **Filter wheel**, brings two scopes, one camera and a wheel of five filters: the same as the file above, with no download, and offline too. If you have any gear, it asks before replacing it, as loading a file does.

Your scopes and filters are saved in this browser and go in a [backup](#back-up-and-restore). The script that [imports collected hours](#import-collected-hours) knows only the example filters: hours from another filter are listed under the name in your image files, and still count.

## Credits and licenses

**Credits and licenses**, at the bottom of **Horizon**, lists everyone whose work the app uses: the preview pictures, the target list, a table of bright stars, the compass correction, the cloud, transparency, temperature and seeing forecasts and the software built in. Each has its credit line, what the app has from it, links to it and its license, and the day those were read. **License text** opens the notice for a piece of software. The page is part of the app, so it reads offline; its links need a connection.
