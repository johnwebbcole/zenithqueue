# Preview maker

Draws each target as each filter on each scope would record it, and measures how bright the target is in each line. The result is a pack: a folder of WebP images and a `pack.json`.

## Set up

Needs Node 24 and Python 3.12 or later. From the repository's root:

```sh
python3 -m venv tools/previews/.venv
tools/previews/.venv/bin/pip install -r tools/previews/requirements.txt
```

## Make the pack

```sh
npm run previews
```

The first run downloads about 3,100 images, 6.5 GB, one at a time with a pause between, and takes several hours. A run that stops carries on from the saved downloads. Later runs take about 10 minutes. It prints its progress, and what it skipped and why. The finished pack is about 117 MB, and `cache/` about 21 GB.

| Folder in `tools/previews/` | Holds |
| --- | --- |
| `pack/` | The finished pack |
| `cache/downloads/` | One folder for each survey image, with the address it came from |
| `cache/work/` | What each stage leaves for the next |

Git ignores all three. Delete `cache/` to start afresh.

### One stage, or a few targets

```sh
npm run previews -- fetch --only m76,ic1805
```

| Stage | What it does |
| --- | --- |
| `fetch` | Downloads each line, and a broadband image, for each scope |
| `crop` | Cuts them to a square as wide as the diagonal of the scope's frame, north up |
| `measure` | Finds how bright the target's bright part is in each line, above the sky |
| `combine` | Turns lines into colors for each filter |
| `write` | Replaces the pack with the targets named, so finish with a run for all of them |

After changing how pictures are drawn in `light.py`, run `combine` and `write` again. After changing `FULL_SIGNAL` or how targets are measured, run `measure` and `write`, then rewrite [the brightness file](#the-brightness-file). After changing a target, scope or filter, run everything.

## The brightness file

The app scores targets with `src/data/signals.json`, which is committed, and not with the pack's `signal`, so that saving pictures changes no score. After making a pack that measures anything differently, rewrite the file and commit it:

```sh
npm run signals
```

It takes every measured target from `pack/pack.json`, with the survey's credit and license. The brightness is under CC BY-NC-SA 4.0, unlike the target list beside it. `npm run publish:web` stops if the pack's brightness differs from the file in the commit being published.

## How the app gets it

The app loads the pack from `previews/`, beside its own files. `scripts/preview-pack-plugin.mjs` serves `pack/` there in development, and copies `pack.json` and the images it lists into `dist/previews/` when you build. It adds `bytes` to each image, so the app can say how much it will download. The service worker doesn't save these files: **Save pictures for use without a connection** on **Targets** does, in IndexedDB; until then the app fetches each picture as it comes near the screen. A device that has saved every image takes a change made only to `pack.json`, such as to a credit, when **Targets** next opens with a connection.

A new pack goes live with the next `npm run publish:web`, which takes `pack/` from this machine and stops if it is missing, incomplete or [measured differently](#the-brightness-file).

A host that serves the pack needs those `bytes` too, so copy it from `dist/previews/`. Share it under the licenses below.

## What is in pack.json

- `targets.<id>.previews`: the image for each `scope:filter`, such as `f4:l-extreme`. Two filters used together are joined with `+`, such as `f4:l-extreme+askar-d2`. A filter that blocks all light has none.
- `targets.<id>.signal`: brightness from 0 to 1 for `ha`, `oiii` and `sii`. `rayleighs` holds the same before scaling.
- `targets.<id>.fallback`: why a target has only broadband images. It then has no `signal`.
- `images.<file>`: `narrowband` or `broadband`, with its size in pixels, source, credit and license. `covers` is the width and height of sky it spans, in arcminutes, centered on the target, north up. The app takes an image with no `covers` to be the scope's frame. `gap` is there only on a picture with no data in part of it, and the app shows it as a line under the picture.
- `sources`, `notes` and `scale`: links for each source, how to read the pack, and the brightness scales.

## How the images are made

- **Coverage:** each image is a square as wide as the diagonal of the scope's frame, so the frame can be turned over it to any angle. The pixels are as fine as when the frame is 1000 across (the narrowband close-ups, 477), and the WebP quality is 60.
- **Colors:** each pair of lines goes to red, green and blue as the design's filter table says. Hb is estimated as a fixed share of Ha, because the survey has no Hb map.
- **Brightness:** each line has one fixed curve for every target, so a faint target looks faint. Never adjust it to suit one image.
- **Signal:** measured on the frame and a little more, or on the widest view on a wider patch, and not on the picture, so changing what is drawn changes no score. It is the mean of the brightest quarter of the target's ellipse, less the sky around it, so a large nebula isn't marked down for the dark parts of its outline. The picture is smoothed over 30 arcseconds first and the brightest 2% left out, so that noise and leftover stars count for little. When a target has no angle on record, the angle that holds the most light is used. Whether the survey removed a nebula as a star is judged by the mean of the whole ellipse.
- **Broadband:** L-Pro shows this. So does every filter for a target below −16° declination, where the narrowband survey stops, and for a small nebula that the survey removed as if it were a star, such as M57.

The survey removes stars, along with nebulae smaller than about 30 arcseconds and some a little larger, resolves about 10 arcseconds, and can lose glows wider than about 3 degrees. Spots remain where bright stars were.

## Sources

| Source | Used for | License |
| --- | --- | --- |
| [Northern Sky Narrowband Survey](https://www.simg.de/nebulae3/dr0_2/) by Stefan Ziegenbalg | Ha, OIII and SII | [CC BY-NC-SA 4.0](https://www.simg.de/licensing.html) |
| [Digitized Sky Survey](https://archive.stsci.edu/publishing/data-use), colored by CDS | Broadband, except as below | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) from STScI, and [ODbL 1.0](https://alasky.cds.unistra.fr/MocServer/query?ID=CDS%2FP%2FDSS2%2Fcolor&get=record&fmt=ascii) on the CDS color survey |
| [Pan-STARRS DR1](https://alasky.cds.unistra.fr/MocServer/query?ID=CDS%2FP%2FPanSTARRS%2FDR1%2Fcolor-i-r-g&get=record&fmt=ascii), colored by CDS | Broadband close-ups of small galaxies, clusters, planetary nebulae and supernova remnants | ODbL 1.0 |

What the two pages for the Digitized Sky Survey say, read on December 27, 2026:

- STScI's [data use policy](https://archive.stsci.edu/publishing/data-use): "these data and derived products may be used freely for all scientific, educational, and non-profit purposes including publication of scientific articles, textbooks, software applications, and websites", under CC BY-NC-SA 4.0, which "forbids the for-profit use of this data". Color DSS images "retain the data rights of all the original plates used to create them". Its [copyright page](https://archive.stsci.edu/dss/copyright.html) names who owns each survey's plates. STScI's site was answering with errors that day, so both were read as Internet Archive copies, of [November 24](https://web.archive.org/web/20261124153835/https://archive.stsci.edu/publishing/data-use) and [October 11, 2026](https://web.archive.org/web/20261011132524/https://archive.stsci.edu/dss/copyright.html).
- The CDS [record for the color survey](https://alasky.cds.unistra.fr/MocServer/query?ID=CDS%2FP%2FDSS2%2Fcolor&get=record&fmt=ascii): `hips_license = ODbL-1.0`, `hips_copyright = CNRS/Unistra`.

The other license pages were read on December 26, 2026. Images are cut out by the [CDS hips2fits service](https://alasky.cds.unistra.fr/hips-image-services/hips2fits). The pack isn't covered by this repository's MIT license: share each image under the license beside it in `pack.json`, with its credit. Two of the three allow only non-commercial use.

To use another source, add a `Source` in `sources.py`, and an entry with the same id in [`src/data/credits.js`](../../src/data/credits.js), which `npm test` checks. It must be one the design's table allows.

## Tests

```sh
npm run test:previews
```

They use made-up images and go nowhere online. `npm test` doesn't run them, so it needs no Python.
