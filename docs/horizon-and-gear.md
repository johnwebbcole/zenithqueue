# Horizon and gear

The **Horizon** screen holds your tree line, also called a mask: how high the trees reach in every direction from your imaging spot. It also lists the scopes and filters the app plans for.

## Import your tree line

![The Tonight screen's "Import your horizon mask" link opens the Horizon screen. After choosing a file with "Import mask", a chart of the example yard's trees appears.](media/import-mask.gif)

1. In Observer Pro, share your horizon mask as a `.hzn` file or a PNG, and save it on this device. Use the `.hzn` file if you can, because it holds the exact heights.
2. In ZenithQueue, open **Horizon** and choose **Import mask**.
3. Choose the file. Your tree line appears, named after the file.

The mask is saved in this browser on this device and is never uploaded. Another browser or device needs its own import.

To change it later, choose **Replace mask**. The new file replaces the old one.

## Read the chart

- **Left to right** is compass direction. North (N) is at both ends and south (S) is in the middle.
- **Bottom to top** is height above the horizon, from 0° at the horizon to 90° straight up.
- **Green** is trees. A target is hidden while it is inside the green.

**Highest trees** gives the tallest point. In the example, "43° at 238°" means trees reach 43° above the horizon in the southwest. The second number is degrees clockwise from north, so east is 90°, south is 180° and west is 270°.

## If the file won't import

![On a phone, choosing a text file of notes shows a red "Couldn't import" message under the button. Choosing the .hzn file then imports the tree line.](media/import-error.gif)

A message under the button says what went wrong, and any mask you already had stays as it was.

| The message says | What to do |
| --- | --- |
| Line 1 (or another number) is not a "direction,altitude" pair | This isn't a horizon file, or it has been edited. Share it from Observer Pro again. |
| The file has no horizon points | The file is empty. Share it from Observer Pro again. |
| Anything else, for a PNG | The browser couldn't read the image. Share it again, or use the `.hzn` file. |

## Scopes and filters

**Scopes** shows how much sky each scope captures. **Frame** is the width and height of one picture in arcminutes; the full moon is about 30 across. **Image scale** is how much sky each pixel covers, in arcseconds.

**Filter wheel** lists the filters in slot order, with the light each one passes.

Both lists are fixed examples for now. You can't edit them in the app yet.
