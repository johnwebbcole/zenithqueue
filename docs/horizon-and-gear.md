# Horizon and gear

The **Horizon** screen holds your site, which is where you observe from, and your tree lines, also called masks: how high the trees reach in every direction from your imaging spot. It also lists the scopes and filters the app plans for, and backs up your settings.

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

## Back up and restore

![On a phone, "Export settings" under Backup saves a file and shows the date of the backup. Choosing it with "Restore from a file" lists the site Chicago and the example tree line, and "Replace my settings" brings them back.](media/backup.gif)

Your settings are saved only in this browser, which can clear them. One file holds them all, including the [camera angles](targets.md#frame-it) you set, but not [your own images](targets.md#keep-your-own-images-beside-it). With it you can get them back or move them to another device. **Backup** is at the bottom of the **Horizon** screen.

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
