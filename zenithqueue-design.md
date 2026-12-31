# ZenithQueue: design and build plan

Dec 23, 2026 · @John

ZenithQueue answers one question each night: which scope should I set up, and what should it shoot, in what order, before each target drops behind the trees? It is a free app for the phone or tablet beside the scope, works offline, and hands its plan to the ASIAIR by copy and paste.

## What it does

- **Horizon:** import your Observer Pro masks, and correct them from real nights.
- **Targets:** list only what clears the trees long enough to be worth shooting, ranked separately for each scope.
- **Switching:** build a sequence for the night, and show the best next target at any moment.
- **Filter previews:** show each target as your dual-band filters would record it, framed for the scope.
- **Scope choice:** compare tonight’s best list for each scope, then set up the one with the better night.
- **Handover:** copy coordinates into an ASIAIR plan, with the frame counts that fill each target’s window.

## Your two scopes

The scopes need different target lists, because the f/4 frame covers about 22 times as much sky.

|  | f/10 scope | f/4 scope |
| --- | --- | --- |
| Setup | [EdgeHD 8](https://celestron.com/products/edgehd-8-optical-tube-assembly), 2032 mm | [FLT 91](https://www.williamoptics.com/products/fluorostar-91) with 0.8x reducer, 432 mm (f/4.75) |
| Frame with the [ASI2600MC Pro](https://us.zwoastro.com/products/new-asi2600mc-mm-pro) | 40 × 27 arcmin | 187 × 125 arcmin |
| Image scale | 0.38 arcsec/pixel | 1.80 arcsec/pixel |
| Best target size | about 2 to 22 arcmin | about 30 to 150 arcmin |
| Typical targets | M1, M76, M97, Medusa Nebula | Heart, California, Rosette, IC 443 |

Both scopes are editable profiles, so a different f/4 scope, reducer or camera changes every calculation at once. You run one scope a night, so the app plans the night for each and helps you choose.

## A night with the app

*Chart: Each scope moves on just before its target reaches the trees (Calculated for Huntsville on January 8, 2027, with the Back Yard 4 mask from Observer Pro)*

Pale bar: clear of the trees and above 30°. Solid bar: planned shooting time. January 8, 2027, 6 PM to 6 AM.\
If you set up f/10\
If you set up f/4

These are two alternative nights from Back Yard 4, one per scope, and you set up only one. The f/10 night runs M76, M1, then M97. The f/4 night runs the Heart Nebula and IC 443, then changes to the Leo Triplet without a filter at 3:20 AM.

The mask decides more than the catalog does. The Heart Nebula is clear until 10:50 PM from Back Yard 4, but never clears the northern trees on the Backyard 6 mask.

Five screens cover the whole job:

1. **Tonight:** both timelines above, one per scope, with a suggested scope and the reason. After you choose, it shows only that scope, with darkness, moon and tree line drawn in.
2. **Targets:** a gallery of filter previews in the scope’s true frame, sorted by score. Filter by scope, filter, time available, type, or “not shot yet”.
3. **Target detail:** altitude curve against the trees, framing with rotation, both filter previews, best months, and hours already collected.
4. **Next up:** a large, red-on-black screen for use at the scope. It shows time left on the current target and the three best replacements.
5. **Horizon and gear:** sites, tree lines, scopes, cameras, the filters in each wheel, and refocus settings.

## How targets are chosen

A target makes the list only if it passes four checks in 5-minute steps through the night:

1. **Dark:** the sun is more than 18° below the horizon.
2. **Clear of the trees:** the target is at least 2° above the tree line at its compass direction, and above your minimum altitude. Start with 30°, and raise it to 40° for f/10 on nights of poor seeing.
3. **Long enough:** at least 90 clear minutes in one stretch.
4. **Moon:** broadband targets need the moon down. Dual-band targets need it at least 40° away when it is more than half lit.

The survivors are scored out of 100. These weights are starting points to tune after a few real nights.

| Factor | Points | Full marks when |
| --- | --- | --- |
| Clear time tonight | 30 | 4 hours or more |
| Fit in the frame | 25 | the target spans from 25% of the frame’s short side to 80% of its long side |
| Signal in the filter | 25 | bright in both of the filter’s lines, judged by the target’s bright parts and not its average |
| Altitude | 10 | average above 60° |
| Unfinished project | 10 | hours collected are under your goal |

Small targets such as M97 fill only about 14% of the f/10 frame but still span over 500 pixels. They keep most of their framing points as long as they span 250 pixels. That applies only to a scope whose pixels are finer than 1 arcsecond, such as the f/10. On the f/4 scope, a target that fills little of the frame loses points for it, so the wide scope gets the wide targets. Targets larger than the frame are marked as mosaics instead of hidden. A target can overfill the short side and still get full marks, so the Heart and Soul nebulae, 150′ across, aren’t marked down on the wide scope.

Losing framing points isn’t always enough, since a tiny target can still be the best one left before dawn. So on a scope whose pixels are 1 arcsecond or coarser, the automatic plan leaves out any target that spans less than 5% of the frame’s short side, about 6′ on the f/4. It stays in Targets with its score, and you can still choose it by hand. If nothing else is clear, that time is left empty.

For several nights, each target’s clear hours on a night are multiplied by its score that night, and the total sets the order. Clear hours alone would favor small targets that stay up all night.

### Switching when the trees win

The planner looks at the whole night at once, because always taking the best target now can leave nothing for 3 AM. It picks the sequence with the most score-weighted minutes, under four rules:

- Each target gets at least 90 minutes.
- Each target switch costs 10 minutes for slewing, centering and autofocus.
- The filter wheel makes a filter change cheap: a turn of the wheel and an autofocus run. There is no limit on changes per night, so each target gets the filter that suits it best. Each line is measured against its own full mark, which flatters SII, so an SII filter is chosen over an Ha/OIII one only when its signal is clearly higher: by at least 0.05 on a scale of 0 to 1, to start with.
- A target can have two windows in one night. From Back Yard 4, the Rosette Nebula is clear from 7:25 PM to 12:40 AM, passes behind the southwestern trees, and returns at 1:55 AM.

**Next up** uses the same scores live. At any moment it ranks replacements by the clear time they have left, shows when each will hit the trees, and names the best filter in the wheel for it. If clouds cost you an hour, **Replan from now** rebuilds the rest of the night.

The planner also marks each target’s meridian crossing, so a flip doesn’t land in the middle of a short block.

### Choosing the scope for the night

Before you set up, the app plans the whole night for each scope and shows the two lists side by side. It suggests one, in a single line such as “f/4 tonight: three good targets, and the Heart Nebula needs 4 more hours”.

The suggestion weighs four things:

- **Score-weighted hours:** the total from each scope’s best sequence.
- **Seeing:** you mark the night as steady, average or poor. Poor seeing counts against f/10, because its 0.38 arcsecond pixels show the blur first.
- **Unfinished projects:** a target close to its goal counts for more.
- **Moon:** a bright moon favors whichever scope has strong dual-band targets.

You can overrule it with one tap. The plan, frame counts and previews then follow the scope you picked.

## The horizon mask

The app imports your masks straight from Observer Pro, so you don’t trace the trees again.

*Chart: Back Yard 4 is open to the east, but trees reach 51° in the southwest (Read from two PNG masks exported by Observer Pro, sampled every 5°)*

Solid blue: Back Yard 4. Dashed gray: Backyard 6. Height of the trees in each compass direction.

Back Yard 4 is your current imaging spot, so it is the default mask. The app keeps other masks by name, and you can switch to one for a night. Backyard 5 and Backyard 6 hold the same tree line at two image sizes.

### Reading Observer Pro files

Observer Pro can share a mask in two forms, and the app accepts both:

1. **The .hzn file, preferred:** [plain text with one direction and altitude pair per line](http://observer.pro/blog/2019/8/20/using-observer-pro-horizons-in-skysafari), separated by a comma. It is exact and tiny.
2. **The PNG, like your examples:** the width covers 360° and the height 180°, with the horizon across the middle. Transparent pixels are sky, and green pixels are blocked.

To read a PNG, the app takes the highest green pixel in each 1° column. The altitude is 90 − 180 × row ÷ image height. Two details in your files need care:

- **Image size varies:** your files are 2048 × 1024 and 6174 × 3072, so the importer must use proportions, not fixed pixels.
- **The right edge is false:** in all three files the outline drops to the horizon in the last degree. The app skips that drop and joins 359° to 0°.

The left edge should be north, because Observer Pro’s own script starts at 0° there. Its pages don’t say whether that is true or magnetic north. One star timed as it goes behind a tree settles both questions.

Stellarium and N.I.N.A. files use similar pairs, and so does [Telescopius](https://forum.telescopius.com/t/request-video-tutorial-on-custom-horizon-scanning-and-import/1182), so the same importer can cover them later.

### Correcting or replacing a mask

These tools fix small errors in an imported mask, and let people without Observer Pro make one:

- **Trace with the phone:** stand at the mount and turn slowly with the camera on the treetops, holding the phone or with it on a tripod. The app finds the skyline in the picture, by day and under cloud. Tap the treetops where it can't, such as after dark.
- **Drag points:** adjust the line on a chart, or type pairs in.
- **Learn from real nights:** when a target fades into branches, tap **Hit the trees**. The app adds that exact direction and altitude to the mask.

A trace takes its directions from the phone's compass, corrected on the device for magnetic declination, so one made in daylight is complete. Phone compasses can still be off by several degrees near metal. To correct that, point at the moon or a bright star, at the end of the trace or on a later night, and the app shifts the whole mask to match. This is optional. Keep separate masks for summer leaves and bare winter branches.

## Dual-band filter previews

The previews can be calculated instead of collected. The [Northern Sky Narrowband Survey](https://www.simg.de/nebulae3/dr0_2/) publishes separate Ha, OIII and SII maps of the sky down to about −16° declination. The app combines the two lines each filter passes, crops to the scope’s frame, and shows roughly what that filter would record.

The survey’s license allows non-commercial use, so a free app can ship previews made from it, with credit and under the same share-alike license. The app still treats the image source as swappable, and a fallback is described below.

| Your filter | Red channel | Green and blue | What it tells you |
| --- | --- | --- | --- |
| Ha/OIII | Ha | OIII | Whether there is real OIII, or only a red cloud |
| OIII/SII | SII | OIII | Whether SII is strong enough to be worth the second filter |
| Hb/SII | SII | Hb, estimated from Ha | Whether SII stands out from the hydrogen. The survey has no Hb map |
| Ha/OIII with either SII filter | SII, Ha, OIII as red, green, blue |  | What a full Hubble-palette image could look like |

Each line gets the same brightness scale on every target, so a faint target looks faint. The measured brightness also feeds the “signal in the filter” score.

Three limits matter:

- **Detail:** the survey resolves about 10 arcseconds. That is plenty for f/4 framing but soft at f/10, so f/10 targets also get a sharper broadband survey image.
- **Southern targets:** anything below −16°, such as the Lagoon and Trifid, has no survey preview and falls back to that broadband image.
- **License:** the survey allows only non-commercial use. The app must stay free of charges and ads, credit the survey, and share the preview images under CC BY-NC-SA 4.0.

For finished examples, each target links to an AstroBin search for its name and your filter. AstroBin has [an API that needs a key](https://astro-otter-space.github.io/Astrobin-WebServices), so in-app photos from it are a later addition. [Its search by telescope or camera](https://welcome.astrobin.com/features/advanced-search) needs a paid AstroBin plan, and by focal length the top one. Your own finished images can sit beside the previews from day one.

### Where the survey can’t be used

The gallery still works outside the survey’s area, or if its terms change, with three replacements:

- **Framing image:** Pan-STARRS color images show each target in the scope’s frame. They cover the sky north of about −30° and are sharp enough for f/10.
- **Filter examples:** real dual-band photos, starting with yours. Other imagers can contribute theirs with written permission and a visible credit.
- **Signal rating:** a hand-checked rating per target, such as “strong Ha, weak OIII”, replaces the measured brightness in the score.

This covers fewer targets at first. About 50 well-chosen ones per season would still make it useful.

## Handing the plan to the ASIAIR

Copy and paste is the dependable route. An independent planner reports that [ASIAIR app 3.0.0 accepts targets pasted in its own Share format](https://github.com/dgsgc/asiair-mosaic-planner). Names and coordinates arrive that way, but exposures and camera angle do not. The app and the ASIAIR app should run on the same phone or tablet, so the clipboard is shared.

1. Tap **Copy plan** in the planner.
2. In the ASIAIR app, open a plan and paste.
3. Enter the filter, exposure and frame count for each line on the planner’s checklist.
4. Match the camera angle after the first plate solve.

Frame counts are what make the switch happen on time. ASIAIR users report that [a plan has one start and stop time, with an optional delay before each target](https://www.cloudynights.com/forums/topic/959109-asiair-plan-mode-delay-between-targets/), not a stop time per target. So the planner turns each window into a number of frames. For example, M76’s 245 minutes, less 10 for setup, holds 43 five-minute frames if dithering and downloads add 8%.

Your setup also refocuses whenever the temperature changes by 2 °C, so the planner sets aside time for that. You enter the temperature drop you expect overnight, or let the forecast fill it in, and it subtracts one autofocus run per 2 °C. If M76’s window had two refocuses of 3 minutes each, its count would fall from 43 frames to 42. The overhead and refocus times start as guesses and are then measured from the timestamps on your own images.

Direct sending over the network is possible but unofficial. That same planner does it with a key copied from the ASIAIR app, and says ZWO doesn’t publish the connection. It stays out of the first version because a ZWO update could break it on a clear night.

## Architecture

*Diagram: Heavy work happens ahead of time, so the app runs offline at the scope (How the parts fit together)*

Target builder, run on your Mac when the catalog changes\
The app, on the web, iPhone, iPad, Android, Mac and Windows\
Catalogs · OpenNGC and Sharpless, · with size corrections\
Preview images · Survey sky images, · cropped to each scope\
Target pack · One data file and the · finished previews\
Horizon and gear · Tree lines, scopes, · cameras, filters\
Sky engine · Altitude, darkness, · moon, clear windows\
Scorer · Ranks targets · for each scope\
Night planner · Builds the sequence · and Next up\
Progress script, on Mac · Reads your image files and · totals hours per filter\
ASIAIR · Plan pasted in, then · images copied out

There is no server and no account. Everything the app needs at the scope is saved on the device, and one export file backs up or moves the settings.

Build it as a web app for your own use first, and keep it as an installable web app. Then wrap the same code with Tauri for iPhone, iPad, Android, Mac and Windows. The app is free, so it needs no payment or sign-in system.

It stays one repository with one Svelte app. The Tauri shell goes in `src-tauri/`, including its generated phone projects. Anything that differs by platform, such as storage, files and motion sensors, goes behind small modules in `src/platform/`, so the screens don't know which one they run on.

Tauri was chosen over Capacitor because Capacitor has no official Windows target. Tauri has no official motion sensor plugin, so a test on real phones must pass before the native apps are built. If it fails, write a small plugin, or bring the choice of shell for phones back to the owner.

| Part | Choice | Why |
| --- | --- | --- |
| App | Svelte app in JavaScript, strongly typed with JSDoc and a strict type check, installable from the web, and wrapped with Tauri for iPhone, iPad, Android, Mac and Windows | One codebase and one shell for every platform |
| Sky math | [Astronomy Engine](https://unpkg.com/astronomy-engine@2.1.19/README.md) | Gives altitude, direction, moon and twilight in the browser |
| Night planner | Dynamic programming over 5-minute steps | Finds the best sequence for a few dozen targets quickly |
| Storage | IndexedDB, plus export to a file | Works offline. Browsers can clear it during the web phase, so export matters |
| Preview maker | Python script with Astropy | Handles sky images and coordinates well |
| Progress | Mac script that writes one small file | A web page can’t read the ASIAIR’s network share |

### Core data

```js
/** @typedef {{ az: number, alt: number }} HorizonPoint */
/** @typedef {{ id: string, site: string, points: HorizonPoint[], marginDeg: number }} Horizon */

/**
 * @typedef {object} Rig
 * @property {string} id
 * @property {string} name
 * @property {number} focalMm
 * @property {{ wPx: number, hPx: number, pixelUm: number }} sensor
 * @property {string[]} filters  in filter wheel order
 * @property {number} refocusEveryC  2 °C on your gear
 * @property {number} refocusMin
 * @property {number} minAltDeg
 */

/**
 * @typedef {object} Target
 * @property {string} id
 * @property {string[]} names
 * @property {number} ra   degrees, J2000
 * @property {number} dec  degrees, J2000
 * @property {[number, number]} sizeArcmin
 * @property {number} [angleDeg]
 * @property {string} type
 * @property {{ ha?: number, oiii?: number, sii?: number }} signal
 * @property {Record<string, string>} previews  "rig:filter" -> image
 */

/**
 * @typedef {object} Block
 * @property {string} rigId
 * @property {string} targetId
 * @property {string} filter
 * @property {string} start
 * @property {string} end
 * @property {number} frames
 * @property {number} subSec
 * @property {"trees" | "low" | "dawn" | "moon" | "better target"} endsBecause
 */
```

### Target data

[OpenNGC](https://raw.githubusercontent.com/mattiaverga/OpenNGC/master/README.md) supplies most targets under a share-alike license, but it can’t be the only source:

- **Missing targets:** the Medusa Nebula and many other faint nebulae are outside the NGC and IC lists. The [Sharpless catalog](https://en.wikipedia.org/wiki/Sharpless_catalog) adds 312 nebulae.
- **Too many targets:** about 10,500 of its 14,000 entries are galaxies, mostly tiny. The first pack should be about 300 hand-checked targets.
- **Wrong sizes for framing:** it lists M76 at 1.1 arcminutes, which is only the bright core. A corrections file fixes sizes by hand.

Observer Pro 1.4.1 also has [basic import and export of object lists](https://apps.apple.com/us/app/id462392803). If the exported file is readable, ZenithQueue can pull in the targets you’ve already saved there.

## Releasing it

ZenithQueue will be a free app, with no purchases, subscriptions or ads. That keeps it within the non-commercial terms of the narrowband survey and the Digitized Sky Survey. Charging later would mean replacing both, or licensing them.

| Source | License | In a free app | What it gives |
| --- | --- | --- | --- |
| [Narrowband survey](https://www.simg.de/licensing.html) | CC BY-NC-SA 4.0 | Yes, with credit to Stefan Ziegenbalg, sharing the previews under the same license | True dual-band previews |
| [Digitized Sky Survey](https://archive.stsci.edu/publishing/data-use), [colored by CDS](https://alasky.cds.unistra.fr/MocServer/query?ID=CDS%2FP%2FDSS2%2Fcolor&get=record&fmt=ascii) | CC BY-NC-SA 4.0 from STScI, and ODbL 1.0 on the CDS color survey | Yes, for non-profit use, with credit, sharing derived images under the same license | Broadband framing images |
| [Pan-STARRS color](http://alasky.cds.unistra.fr/MocServer/query?ID=CDS%2FP%2FPanSTARRS%2FDR1%2Fcolor-i-r-g&get=record&fmt=html) | ODbL 1.0 | Yes, with credit and share-alike terms on the data | Sharp framing images, 76% of the sky |
| [Sloan Digital Sky Survey](https://sdss.org/collaboration/image-use-policy/) | CC BY 4.0 | Yes, with credit | Framing images, mostly galaxies |
| [Legacy Surveys](https://a.legacysurvey.org/acknowledgment) | CC BY 4.0 | Yes, with their exact credit line | Framing images, part of the sky |
| [OpenNGC](https://raw.githubusercontent.com/mattiaverga/OpenNGC/master/README.md) target list | CC BY-SA 4.0 | Yes, with credit, sharing the target file under the same license | Names, positions, sizes |
| Contributed photos | Written permission from each photographer | Yes, as each agrees | Real filter examples |
| AstroBin photos | Each photographer’s own | Link only | More examples online |

This is a reading of the license pages, not legal advice. Creative Commons licenses also forbid adding copy protection, which the App Store applies to apps, so offer the preview pack as an open download too. Check the final list before release.

Other people’s setups also change the design:

- **Gear:** every scope, camera and filter comes from an editable profile. Yours ship as an example, not as the only choice.
- **Horizon:** many users won’t have Observer Pro, so the phone trace and the other import formats become part of the release.
- **Sky:** the narrowband survey stops at −16° declination. Southern users would see mostly broadband previews, so say that up front.
- **Privacy:** site location and tree lines stay on the device. There are two exceptions, each off until you turn it on. The forecast sends your position rounded to 0.1°, about 10 km, to the weather services the app names: Open-Meteo, Canada’s weather service for seeing, and Astrospheric if you enter your own key for it. Agent access lets an AI agent read a night’s plan, whose times show roughly where you are: about 10 km from one night, and about 1 km from many. Keep your own coordinates out of the public repository.
- **Names:** say it works with ASIAIR and Observer Pro, and that neither company made or endorses it.

## Build plan

Each phase ends with something you can use at the scope. Phase 2 already replaces the hand copying.

| Phase | What you build | Done when |
| --- | --- | --- |
| 0. Prove the unknowns | A pasted ASIAIR plan, a trial import of an Observer Pro .hzn file | All three work with your own gear, or the design changes |
| 1. What’s up tonight | Mask import, two scope profiles, 50 targets, altitude curves against the trees | Times match an independent calculation within 5 minutes for 10 targets, and one star is timed going behind a real tree |
| 2. Plan the night | Scoring, sequence, scope suggestion, Next up, Copy plan with frame counts | You run a full night from the plan without retyping coordinates |
| 3. Filter previews | Preview maker using the narrowband survey, with fallback images, target pack, gallery and filters | You can pick a target from pictures alone, for either scope |
| 4. Learn from your nights | Progress script, Hit the trees, measured overhead, replan after clouds | Unfinished targets come back on their own, with correct hours |
| 5. Release it | Free apps for iPhone, iPad, Android, Mac and Windows; setup for any site, scope, camera and filter; phone horizon trace; Stellarium, N.I.N.A. and Telescopius import; credits page | Testers get a good plan without your help, and every image is credited and used within its license |

### Phase 0 checklist

- [ ] Share a plan from the ASIAIR app, save the text, change one target, and paste it back
- [ ] Check in Plan mode whether your version offers a stop time per target
- [x] Export Back Yard 4 from Observer Pro as a .hzn file, and check that it matches the PNG. They agree to a median of 0.05° and both start at 0°. A timed star must still show whether 0° is true or magnetic north
- [ ] Tell the narrowband survey’s author about the app, and confirm the credit line. This is a courtesy and doesn’t hold up any work
- [ ] Try the free [ASIAIR Mosaic Planner](https://github.com/dgsgc/asiair-mosaic-planner), which already reads horizon files and copies plans

That last check could save work. The planner is open source under the MIT license, so its plan format code can be reused. Its page describes no target suggestions or switching, which are the core of this app.

### How to test it

- **Sky math:** compare against known values. On January 8, 2027, from Huntsville, M1 should peak at 77° near 10:10 PM.
- **Horizon edges:** your three masks are the first test files. Backyard 5 and 6 must import within 1.5° of each other, with no false drop at north. Also test the Rosette’s two windows on Back Yard 4 and an empty mask.
- **Planner:** no block may start before a target clears the trees, end after it reaches them, or run under 90 minutes.
- **At the scope:** turn on airplane mode and run the whole night’s screens.

## Risks

| Risk | What to do |
| --- | --- |
| ZWO changes the pasted plan format | Keep the format in one small module, and always offer plain coordinates to copy |
| The mask is wrong by a few degrees | Keep the 2° margin and correct it with Hit the trees |
| Previews promise too much | Use one brightness scale, and label them as survey data |
| The browser clears saved settings | Prompt for an export after every horizon or gear change |
| The camera or compass doesn't work in Tauri on a phone | Test on real phones before building the native apps |

## Decisions

This register is the authority on what is settled. The sections above explain the reasons. Issues cite these IDs, and `node scripts/roadmap.mjs` reports an issue that cites an ID that is missing or no longer in force.

**To change a decision:** never edit what a row means. Add a row with the next ID, change the old row's text to `Replaced by D-nn`, and correct the section above. Then update every issue the script reports, and check the finished work it lists. Only the owner changes a decision. Every push is checked for reworded rows, by the pre-push hook.

| ID | Decision | Section |
| --- | --- | --- |
| D-1 | Back Yard 4 is the imaging spot and the default mask. | The horizon mask |
| D-2 | The scopes are the EdgeHD 8 at 2032 mm and the FLT 91 with 0.8x reducer at 432 mm, both with the ASI2600MC Pro. Both are editable profiles. | Your two scopes |
| D-3 | One scope is used per night. The app plans the night for each, suggests one with a one-line reason, and one tap overrules it. | Choosing the scope for the night |
| D-4 | The app is for public release. Every scope, camera, filter and site is editable, and the owner's gear ships only as an example. | Releasing it |
| D-5 | The app is free, with no purchases, subscriptions, ads or sign-in. This replaced an earlier plan for a paid app. | Releasing it |
| D-6 | Previews use the narrowband survey from the start, with credit, shared under CC BY-NC-SA 4.0. The image source stays swappable. | Dual-band filter previews |
| D-7 | Replaced by D-38 | Architecture |
| D-8 | Replaced by D-39 | Dual-band filter previews |
| D-9 | There is no server and no account. Everything needed at the scope is on the device and works offline. | Architecture |
| D-10 | Replaced by D-40 | Releasing it |
| D-11 | Five screens cover the job: Tonight, Targets, Target detail, Next up, and Horizon and gear. | A night with the app |
| D-12 | Dark means the sun is more than 18° below the horizon. | How targets are chosen |
| D-13 | Clear means at least 2° above the tree line and above the scope's minimum altitude, which starts at 30° and can be raised, such as to 40° for f/10 in poor seeing. | How targets are chosen |
| D-14 | Checks run in 5-minute steps. A target is listed only with at least 90 clear minutes in one stretch. | How targets are chosen |
| D-15 | Broadband needs the moon down. Dual-band needs it at least 40° away when it is more than half lit. | How targets are chosen |
| D-16 | Replaced by D-41 | How targets are chosen |
| D-17 | Replaced by D-42 | How targets are chosen |
| D-18 | The planner looks at the whole night, using dynamic programming over 5-minute steps to get the most score-weighted minutes. It never just takes the best target now. | Switching when the trees win |
| D-19 | Each target gets at least 90 minutes, and each target switch costs 10. Filter changes are cheap and unlimited, so each target gets the filter that suits it best. | Switching when the trees win |
| D-20 | A target can have two windows in one night. | Switching when the trees win |
| D-21 | The planner marks each target's meridian crossing, so a flip doesn't land in the middle of a short block. | Switching when the trees win |
| D-22 | Next up uses the planner's scores. It ranks replacements by clear time left, and shows when each hits the trees and its best filter. Replan from now rebuilds the rest of the night. | Switching when the trees win |
| D-23 | The scope suggestion weighs score-weighted hours, seeing (steady, average or poor), unfinished projects, and the moon. Poor seeing counts against f/10. | Choosing the scope for the night |
| D-24 | Masks import from Observer Pro as .hzn (preferred) or PNG. PNGs are read by proportion, and the false drop in the last degree is skipped. | Reading Observer Pro files |
| D-25 | The app keeps several masks by name, such as summer and winter, and can switch for a night. | The horizon mask |
| D-26 | Replaced by D-46 | Correcting or replacing a mask |
| D-27 | Preview channels follow the design's filter table. Hb is estimated from Ha, because the survey has no Hb map. | Dual-band filter previews |
| D-28 | Each line has one brightness scale across all targets, so faint targets look faint. Previews are labeled as survey data, and the measured brightness feeds the signal score. | Dual-band filter previews |
| D-29 | Targets below −16° use a broadband image instead. Targets for f/10 also get a sharper broadband image. | Dual-band filter previews |
| D-30 | Plans reach the ASIAIR by copy and paste in its Share format. The format lives in one small module, and plain coordinates can always be copied. Direct network sending is not in the first version. | Handing the plan to the ASIAIR |
| D-31 | Frame counts make the switch happen on time. They allow 10 minutes for setup, 8% for dithering and downloads, and one refocus per 2 °C of expected drop. These start as guesses and are later measured from image timestamps. | Handing the plan to the ASIAIR |
| D-32 | Replaced by D-37 | Architecture |
| D-33 | Target data comes from OpenNGC plus published sources for what it lacks, with sizes corrected by hand, under CC BY-SA 4.0. The first full pack is about 300 hand-checked targets. | Target data |
| D-34 | AstroBin photos are linked, never copied. The user's own finished images can sit beside the previews. | Dual-band filter previews |
| D-35 | Every source is credited within its license, and the preview pack is also an open download. The app says that ZWO and Observer Pro neither made nor endorse it. | Releasing it |
| D-36 | One export file backs up or moves the settings. The app prompts for an export after every horizon or gear change. | Architecture; Risks |
| D-37 | The app is an installable web app, and the same code is wrapped with Tauri for iPhone, iPad, Android, Mac and Windows. A test of the camera and compass on real phones must pass before the native apps are built. Sky math uses Astronomy Engine, the preview maker is Python with Astropy, and collected hours come from a Mac script that writes one small file. | Architecture |
| D-38 | Source is JavaScript and Svelte 5, strongly typed with JSDoc. Calculations live in `src/core/`, with no Svelte or DOM. This replaced Vue, because the owner wants experience with Svelte. | Architecture |
| D-39 | The filter wheel holds, in slot order: a dark filter, Optolong L-Pro, Optolong L-eXtreme, Antlia ALP-T 5 nm SII & Hb, and Askar ColourMagic D2. This replaced a list that had the L-Ultimate and no dark filter. | Dual-band filter previews |
| D-40 | Replaced by D-48 | Releasing it |
| D-41 | Replaced by D-43 | How targets are chosen |
| D-42 | Small targets keep most framing points if they span 250 pixels, but only on a scope whose pixels are finer than 1 arcsecond. On a wider one they lose points as they fill less of the frame. Targets larger than the frame are marked as mosaics, not hidden. | How targets are chosen |
| D-43 | Scores are out of 100: clear time 30, frame fit 25, filter signal 25, altitude 10, unfinished project 10. Full marks are as in the design's table, where framing keeps full marks up to 80% of the frame's long side. A large nebula's signal is judged by its bright parts, so a low average over its whole outline doesn't mark it down. The weights are starting points, kept in one place for tuning. This replaced a rule that took framing points off above 80% of the short side. | How targets are chosen |
| D-44 | An SII filter is chosen over an Ha/OIII one only when its signal share is higher by a margin. The margin starts at 0.05 and is kept beside the weights for tuning. | Switching when the trees win |
| D-45 | Several nights are ordered by clear hours times that night's score, added up over the chosen nights. | How targets are chosen |
| D-46 | A mask can be traced with the phone, edited by dragging or typing points, and corrected with Hit the trees. A trace finds the skyline in the camera's picture where it can, and takes taps where it can't. Its directions come from the phone's compass, corrected on the device for magnetic declination, and a trace is complete without anything more. Checking north on the moon or a bright star is optional, at the end of the trace or later. | Correcting or replacing a mask |
| D-47 | On a scope whose pixels are 1 arcsecond or coarser, the automatic plan leaves out any target whose long side spans less than 5% of the frame's short side. The target is still listed and scored in Targets, and can still be chosen by hand. Time when nothing else is clear is left empty. The 5% is a starting point, kept beside the weights for tuning. | How targets are chosen |
| D-48 | Replaced by D-49 | Releasing it |
| D-49 | Site location and tree lines stay on the device. They never go in the repository, issues or pull requests. There are two exceptions, each off until the user turns it on. With the forecast, the browser sends the site's latitude and longitude rounded to 0.1°, about 10 km, and nothing else about the site, to the weather services the app names: Open-Meteo, and Canada's weather service for seeing. They go to Astrospheric too if the user enters their own key for it, and that key goes nowhere else. Someone who agreed before a service was named must agree again before anything goes to it. With agent access, an AI agent can read the times in a night's plan. From them it can work out roughly where the site is, to about 10 km from one night and about 1 km from many, and they hint at the tree line. No tool gives it the site's position or the tree line, and the switch says what it can work out. This replaced a rule that allowed one weather service. | Releasing it |

### Open questions

The design doesn't settle these. Issues cite them, and use the "until answered" choice in the smallest, easiest-to-change form. When the owner answers, add a decision and change the question to `Answered by D-nn`.

| ID | Question | Until answered |
| --- | --- | --- |
| Q-1 | How is filter signal scored before the previews supply measured brightness? | A target with no signal data gets half marks, and shows as "not rated". |
| Q-2 | What is the goal for hours per target, and how does it score before any hours are recorded? | With no goal set, every target counts as unfinished and gets all 10 points. |
| Q-3 | The architecture names IndexedDB, but the code saves settings in localStorage. Which stays? | Keep settings in localStorage. Put preview images in IndexedDB. |
| Q-4 | How do scores fall between full marks and zero? | Straight lines, with every breakpoint a named constant beside the weights. |
| Q-5 | Does the 40° moon rule apply while the moon is below the horizon? | No. A moon that is down never blocks a target. |
| Q-6 | Do a block's 90 minutes include its 10 minutes of setup? | Yes. |
| Q-7 | How much does seeing count against f/10? | Multiply the f/10 total by 1, 0.9 or 0.6 for steady, average or poor. |
| Q-8 | Can Observer Pro's exported object list be read, and is it worth importing? | Don't build it. |
| Q-9 | Is 0° in an Observer Pro mask true or magnetic north? Issue #5 settles it. | Treat it as true north. |

## Name

The project is named ZenithQueue. On December 24, 2026, zenithqueue.com and zenithqueue.dev were both free, and GitHub had no public repository or account called zenithqueue. Neither domain is registered yet.

The other names considered are listed below. All were free in the same places on the same day.

### Zenith and similar

| Name | .com | .dev | GitHub | Why it fits |
| --- | --- | --- | --- | --- |
| ZenithQueue | zenithqueue.com | zenithqueue.dev | zenithqueue | Targets lined up for their best time |
| ZenithNight | zenithnight.com | zenithnight.dev | zenithnight | Making the most of one night |
| ZenithLineup | zenithlineup.com | zenithlineup.dev | zenithlineup | Tonight’s targets in order |
| ZenithTonight | zenithtonight.com | zenithtonight.dev | zenithtonight | What is riding high right now |
| ZenithSequencer | zenithsequencer.com | zenithsequencer.dev | zenithsequencer | Zenith plus the imager’s word for a night’s run |
| AzimuthPlan | azimuthplan.com | azimuthplan.dev | azimuthplan | Azimuth is the compass direction the horizon mask uses |
| AzimuthSky | azimuthsky.com | azimuthsky.dev | azimuthsky | The view of the sky in each direction |
| MeridianQueue | meridianqueue.com | meridianqueue.dev | meridianqueue | Targets peak as they cross the meridian |
| TransitSlate | transitslate.com | transitslate.dev | transitslate | A transit is the moment a target is highest |

### Other planning names

| Name | .com | .dev | GitHub | Why it fits |
| --- | --- | --- | --- | --- |
| SkySequencer | skysequencer.com | skysequencer.dev | skysequencer | Puts the night’s targets in order |
| SkyRunSheet | skyrunsheet.com | skyrunsheet.dev | skyrunsheet | A timed running order, like a show’s |
| SkyPlanBoard | skyplanboard.com | skyplanboard.dev | skyplanboard | The whole night’s plan on one board |
| SkyViewPlan | skyviewplan.com | skyviewplan.dev | skyviewplan | Sky view and planning, said directly |
| SkyViewPlanner | skyviewplanner.com | skyviewplanner.dev | skyviewplanner | The same idea, named as a tool |
| NightSkyAgenda | nightskyagenda.com | nightskyagenda.dev | nightskyagenda | Tonight’s schedule in plain words |
| NightSkySlate | nightskyslate.com | nightskyslate.dev | nightskyslate | The slate of targets for tonight |
| ZenithAgenda | zenithagenda.com | zenithagenda.dev | zenithagenda | A schedule built around targets riding high |
| ZenithSlate | zenithslate.com | zenithslate.dev | zenithslate | The shortest of the ten to say |
| SlewPlanner | slewplanner.com | slewplanner.dev | slewplanner | Plans each move of the scope |

Squarespace listed each .com at $10 for the first year and $22 after, and each .dev at $30 a year. These checks don’t cover trademarks or app store names, and private GitHub repositories don’t show in a search.

## Sources

Pages read on December 23, 2026. ASIAIR behavior comes from users and an independent developer, not ZWO, so phase 0 tests it on your unit.

- [Northern Sky Narrowband Survey, data release 0.2](https://www.simg.de/nebulae3/dr0_2/)
- [ASIAIR Mosaic Planner](https://github.com/dgsgc/asiair-mosaic-planner)
- [Cloudy Nights: delay between targets in Plan mode](https://www.cloudynights.com/forums/topic/959109-asiair-plan-mode-delay-between-targets/)
- [Telescopius forum: custom horizon import](https://forum.telescopius.com/t/request-video-tutorial-on-custom-horizon-scanning-and-import/1182)
- [OpenNGC](https://raw.githubusercontent.com/mattiaverga/OpenNGC/master/README.md) and the [Sharpless catalog](https://en.wikipedia.org/wiki/Sharpless_catalog)
- [AstroBin advanced search](https://welcome.astrobin.com/features/advanced-search) and [AstroBin API library](https://astro-otter-space.github.io/Astrobin-WebServices)
- [EdgeHD 8](https://celestron.com/products/edgehd-8-optical-tube-assembly), [Fluorostar 91](https://www.williamoptics.com/products/fluorostar-91) and [ASI2600MC Pro](https://us.zwoastro.com/products/new-asi2600mc-mm-pro) specifications

* [Observer Pro: horizons in SkySafari](http://observer.pro/blog/2019/8/20/using-observer-pro-horizons-in-skysafari) and its [App Store page](https://apps.apple.com/us/app/id462392803), read December 24, 2026
* Your masks Back Yard 4, Backyard 5 and Backyard 6, measured from the PNG files

- [Narrowband survey licensing](https://www.simg.de/licensing.html), read December 24, 2026
- STScI's [data use policy](https://archive.stsci.edu/publishing/data-use) and [DSS copyright page](https://archive.stsci.edu/dss/copyright.html), and the CDS [color survey record](https://alasky.cds.unistra.fr/MocServer/query?ID=CDS%2FP%2FDSS2%2Fcolor&get=record&fmt=ascii), read December 27, 2026 (STScI's as Internet Archive copies, since its site was answering with errors)

* [Pan-STARRS color record](http://alasky.cds.unistra.fr/MocServer/query?ID=CDS%2FP%2FPanSTARRS%2FDR1%2Fcolor-i-r-g&get=record&fmt=html), [Sloan image policy](https://sdss.org/collaboration/image-use-policy/) and [Legacy Surveys credits](https://a.legacysurvey.org/acknowledgment), read December 24, 2026
