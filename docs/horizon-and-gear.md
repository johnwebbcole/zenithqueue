# Horizon and gear

The **Horizon** screen holds your site, which is where you observe from, and your tree lines, also called masks: how high the trees reach in every direction from your imaging spot. It also lists the scopes and filters the app plans for, imports the hours you have collected, and backs up your settings.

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

The site is saved in this browser on this device and is never uploaded. To keep a copy, [back it up](#back-up-and-restore).

If a field is wrong, a message under it says why, and nothing is saved. If you refuse location permission, or the device can't find where it is, a message says so and the fields stay as they were.

## Import your tree line

ZenithQueue reads Observer Pro's horizon files. Observer Pro's maker didn't make or endorse ZenithQueue.

![The Tonight screen's "Import your horizon mask" link opens the Horizon screen. After choosing a file with "Import mask", a chart of the example yard's trees appears.](media/import-mask.gif)

1. In Observer Pro, share your horizon mask as a `.hzn` file or a PNG, and save it on this device. Use the `.hzn` file if you can, because it holds the exact heights.
2. In ZenithQueue, open **Horizon** and choose **Import mask**.
3. Choose the file. Your tree line appears, named after the file.

The mask is saved in this browser on this device and is never uploaded. For another browser or device, import it again or [restore a backup](#back-up-and-restore).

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

## If the file won't import

![On a phone, choosing a text file of notes shows a red "Couldn't import" message under the button. Choosing the .hzn file then imports the tree line.](media/import-error.gif)

A message under the button says what went wrong, and any masks you already had stay as they were.

| The message says | What to do |
| --- | --- |
| Line 1 (or another number) is not a "direction,altitude" pair | This isn't a horizon file, or it has been edited. Share it from Observer Pro again. |
| The file has no horizon points | The file is empty. Share it from Observer Pro again. |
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
| Each refocus | 3 min | Much longer gaps within one target, less the usual gap |

- A measured time replaces the guess once it comes from **3 nights**. Tap **Use the guess** to go back, and clear it to use the measured time again. That choice is in your [backup](#back-up-and-restore).
- Gaps over 30 minutes are taken as clouds or a break and ignored. A planned wait shorter than that counts as setup.
- The longest pause on a target in one go may be the meridian flip, so it isn't counted as a refocus. If the rest are too few, too common or too different, the app says no refocus could be told apart, and the guess stays.
- The latest 30 nights in the file are used, for both scopes together, since the file doesn't say which scope took a frame.
- If you imported a file before the app measured times, import it again.

These change only the frame counts. The planner still allows 10 minutes for each change of target.

For example, if your last frame of one target ends at 9:00 PM and the next target's first begins at 9:14 PM on most nights, setup is measured as 14 minutes, and each count makes room for it.

## Back up and restore

![On a phone, "Export settings" under Backup saves a file and shows the date of the backup. Choosing it with "Restore from a file" lists the site Chicago and the example tree line, and "Replace my settings" brings them back.](media/backup.gif)

Your settings are saved only in this browser, which can clear them. One file holds them all, including the [camera angles](targets.md#frame-it) and [hour goals](targets.md#hours-and-goals) you set, but not [your own images](targets.md#keep-your-own-images-beside-it). With it you can get them back or move them to another device. **Backup** is at the bottom of the **Horizon** screen.

**The file holds your site's location and your tree lines.** Keep it somewhere private.

To export:

1. Choose **Export settings**. A phone or tablet opens its share sheet, where it can; anything else downloads the file.
2. Keep the file. It is named for the day, such as `zenithqueue-2027-01-08.zenithqueue.json`.

After you change your site or tree lines, or switch masks, a reminder reads **Not backed up since your last change**, with its own **Export settings** button. It shows on every screen except **Next up**, until you export. **Last backup** under **Backup** shows the date of the last one. The app can't tell whether you kept the file.

To restore, on this device or another:

1. Open **Horizon**, go to **Backup** and choose **Restore from a file**.
2. Choose your `.zenithqueue.json` file. The app lists what is in it, such as "Site: Chicago" and the name of each tree line.
3. Choose **Replace my settings** to replace everything saved on this device, or **Cancel** to change nothing. A mask that isn't in the file is removed.

A backup made before the app kept several masks still restores, with its one tree line. A newer backup can't be restored by an older copy of the app, which asks you to update it.

A file that can't be restored changes nothing:

| The message says | What to do |
| --- | --- |
| This isn't a ZenithQueue backup | Choose a file that ends in `.zenithqueue.json`. |
| This backup was made by a newer version of ZenithQueue | Update the app on this device, then restore again. |
| This backup is damaged | The file has been edited or is incomplete. Use another backup. |

## Scopes and filters

**Scopes** shows how much sky each scope captures. **Frame** is the width and height of one picture in arcminutes; the full moon is about 30 across. **Image scale** is how much sky each pixel covers, in arcseconds.

**Filter wheel** lists the filters in slot order, with the light each one passes. The dark filter blocks all light.

Both lists are fixed examples for now. You can't edit them in the app yet.

## Credits and licenses

**Credits and licenses**, at the bottom of **Horizon**, lists everyone whose work the app uses: the preview pictures, the target list and the software built in. Each has its credit line, what the app has from it, links to it and its license, and the day those were read. **License text** opens the notice for a piece of software. The page is part of the app, so it reads offline; its links need a connection.
