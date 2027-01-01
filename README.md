# ZenithQueue

Plans a night of astrophotography around your trees: which scope to set up, and what to shoot, in what order, before each target drops out of view.

Free, with no purchases or ads. Use it at <https://zenithqueue.jwc.dev>. Early development. The [design and build plan](zenithqueue-design.md) describes where it is going. So far it has the app shell, setting your site, your own scopes, camera and filters, typed in or loaded from a file, horizon import from Observer Pro, Stellarium, N.I.N.A. and Telescopius, saving a tree line as a .hzn file, a gallery of the targets that are clear of the trees and the moon on a given night or over a run of several, with a cloud, transparency and seeing forecast if you turn it on, pictured in each scope's frame, scored, filtered and searchable by name, a page for each target with a chart of its altitude against those trees, the camera frame turned over its picture, its best months and your own images of it, a plan of the night for each scope with one suggested, copying the chosen plan to the ASIAIR with a checklist of frame counts, a red-on-black Next up screen for use at the scope, with a Hit the trees button that corrects the tree line and a Replan from now button that rebuilds the rest of the night, frame counts that use times measured from your own images, several tree lines kept by name, editing a tree line or drawing one by hand, tracing one by turning round with a phone in your hand or on a tripod, whose camera finds where the sky stops, a backup file for your settings, tools that let an AI agent in your browser set the app up and plan a night if you turn them on, a page crediting every source and its license, and offline use once installed from the browser.

ZenithQueue works with the ASIAIR app and reads Observer Pro horizon files. Neither ZWO nor the maker of Observer Pro made or endorses it.

## Using it

![Importing a tree line: the "Import mask" button on the Horizon screen, then a chart of the trees in every direction.](docs/media/import-mask.gif)

The [user guide](docs/README.md) shows each finished screen, step by step.

## Collected hours

On a Mac, `npm run progress -- <folder of images>` totals your hours on each target and filter into one small file, which the app imports. It reads only the FITS headers and writes no coordinates. See [Import collected hours](docs/horizon-and-gear.md#import-collected-hours).

## Develop

```sh
npm install
npm run dev
npm test        # type check, then unit tests
npm run build
```

Source is JavaScript, strongly typed with JSDoc and checked by `npm run typecheck`. Nothing compiles from TypeScript.

The tests compare the app's dusk, dawn and window times with ones worked out by Astropy, saved in `src/core/fixtures/reference-windows.json`, so `npm test` needs no Python. To work them out again, such as after a target's position changes:

```sh
python3 -m venv /tmp/astropy && /tmp/astropy/bin/pip install astropy
/tmp/astropy/bin/python scripts/reference-windows.py
```

Pictures of each target through each filter are made by a Python script, described in [tools/previews](tools/previews/README.md). With a pack made on this machine, `npm run dev` serves it and `npm run build` copies it into `dist/previews/`. Without one, the app shows empty frames.

### Publish

```sh
npm run publish:web -- --dry-run   # everything but the source maps, the push and the release
npm run publish:web                # put origin/main at https://zenithqueue.jwc.dev
```

This runs on the owner's Mac, which holds the preview pack. It builds `origin/main` in a temporary checkout, not your working folder, runs the type check, unit tests and build there, and searches the result for your coordinates and tree line. Then it replaces the `gh-pages` branch, which GitHub Pages serves, with that build as a single commit. It then waits up to 3 minutes for the site to serve the new build. If GitHub's deploy fails, it runs the failed job again once and allows another 3 minutes. If the new build never shows, it ends with an error that links to the deploy. It stops before the push if the pack is missing or out of date, if anything personal turns up, or if `git config user.email` isn't your GitHub noreply address.

Each publish of a new commit gets a [GitHub release](https://github.com/johnwebbcole/zenithqueue/releases), with the version the app's header shows. The version starts at the one in `package.json` and goes up by one patch each time, from the tags on GitHub. For a bigger step, raise `package.json` in a pull request. The notes list what changed since the last release. This needs [`gh`](https://cli.github.com/) signed in with write access, or nothing is published. If the push works and the release fails, run the command again. `--dry-run` shows the version and the notes.

To get [error reports](docs/error-reports.md), put these in `.env.local`, which git ignores:

```sh
ZENITHQUEUE_SENTRY_DSN=…   # where the app sends them, from the Sentry project's Client Keys
SENTRY_AUTH_TOKEN=…        # a secret organization token, so that traces show the source
```

Only this command reads them, so no other build sends reports. Without the first, the published app sends none. With both, it also makes source maps, searches them for personal data like the rest, sends them to Sentry, and removes them before the push. `--dry-run` sends none. If Sentry doesn't take them, the publish goes on and says that traces won't be readable. The Sentry project is taken to be named `zenithqueue`, and the organization is read from the token. Set `SENTRY_PROJECT` or `SENTRY_ORG` if yours differ.

To [count visits](docs/visit-counts.md), put the measurement ID of a Google Analytics 4 web data stream there too:

```sh
ZENITHQUEUE_GA_MEASUREMENT_ID=…   # G- and letters and digits
```

It ends up in the published files, so it isn't a secret, but only this command reads it, so no other build reports to your property. Without it, the published app counts nothing. A value that isn't a measurement ID stops the publish.

## Personal data

The app keeps your site and tree lines on your device. There are two exceptions, each off until you turn it on.

**The [cloud and temperature forecast](docs/targets.md#use-a-cloud-and-temperature-forecast).** With it on, your browser sends [Open-Meteo](https://open-meteo.com/), a public weather service, your latitude and longitude rounded to 0.1°, about 10 km, and nothing else about your site. It makes two requests to it, one to the service's forecast address and one to its air quality address. The rest of each is the same for everyone: hourly cloud and temperature for 16 days, and hourly haze for 7, in universal time. For the seeing, it sends [Canada's weather service](https://eccc-msc.github.io/open-data/en/) the same rounded position, as a box 0.2° across, with one request for each dark hour of the night on a chart. Which hours those are depends on your site and the date. None of these requests carries a referrer or cookies. As with any website, each service sees your internet address, the app's address and your browser's usual headers. Open-Meteo can keep its logs for up to 90 days. If you turned the forecast on before it had seeing, nothing goes to Canada's weather service until you agree to that too. Restoring a backup never turns either on without asking.

**[AI agent access](docs/horizon-and-gear.md#let-an-ai-agent-use-the-app).** With it on, an AI agent in your browser can change your site and gear and read your plans, and what it reads may go to the company that runs it. No tool gives it your position, elevation, site name or tree line. But from the times in a plan it can work out roughly where you are, to about 10 km from one night and about 1 km from many, and get a hint of your trees. An agent that can read the page itself may also see what is on screen. The switch isn't in backups, so restoring one never turns it on.

**Error reports.** These hold nothing about your site, so they aren't a third exception, but they are on from the start. When something unexpected breaks in the app at <https://zenithqueue.jwc.dev>, your browser sends a report to [Sentry](https://sentry.io/): the kind of error, the ordinary words of its message, where in the code it happened, the app's version, and your browser's name and version. Your position, time zone, tree lines, plans, files and keys are never in it. As with any website, Sentry sees your internet address, from which a rough location such as a city can be worked out. To turn reports off, turn on Global Privacy Control or Do Not Track in your browser. [Error reports](docs/error-reports.md) has the details. A build of your own sends none.

**Visit counts.** These hold nothing you saved, so they aren't an exception either, and they are on from the start too. When you open the app at <https://zenithqueue.jwc.dev>, your browser tells [Google Analytics](https://marketingplatform.google.com/about/analytics/) that the page was viewed, with the app's address, the website that linked you if one did, your browser's language and your screen's size. Your position, time zone, tree lines, plans, files and keys are never in it, and none of Google's code runs in the app. As with any website, Google sees your internet address, and works out a rough location such as a city from it. There are no cookies, so each load counts as a new visitor. Global Privacy Control or Do Not Track turns this off. [Visit counts](docs/visit-counts.md) has the details. A build of your own sends none.

Coordinates and tree lines never go in git. In development, the app loads the example gear when there is none. To load your site and tree line automatically too, create `private/setup.json`; the folder and all `.hzn` files are ignored.

```json
{
  "site": { "name": "My yard", "lat": 0, "lon": 0, "elevM": 0, "tz": "America/Chicago" },
  "horizonFile": "/private/my-yard.hzn"
}
```

## Planned work

Planned work and findings are [GitHub issues](https://github.com/johnwebbcole/zenithqueue/issues), grouped into milestones by build phase.

## License

The code is under the [MIT license](LICENSE). It doesn't cover:

- the target list, `src/data/targets.json`, which is under [CC BY-SA 4.0](src/data/LICENSE). See [Target list](#target-list).
- each target's measured brightness, `src/data/signals.json`, which is under [CC BY-NC-SA 4.0](src/data/LICENSE), for non-commercial use only. See [Measured brightness](#measured-brightness).
- the bright star table, `src/data/brightStars.js`, which is under [CC BY 4.0](src/data/LICENSE), from the [IAU Catalog of Star Names](https://www.pas.rochester.edu/~emamajek/WGSN/IAU-CSN.txt).
- the World Magnetic Model's numbers, `src/data/wmm.js`, which are [U.S. Government material](https://www.ncei.noaa.gov/products/world-magnetic-model), not subject to copyright.
- the preview pictures, which have their sources' licenses. See [Pictures](#pictures).

## Pictures

The preview pictures aren't part of the source code or covered by its license. The published app, on the `gh-pages` branch, carries a copy, under the pictures' own licenses. They are made from the [Northern Sky Narrowband Survey](https://www.simg.de/nebulae3/dr0_2/) by Stefan Ziegenbalg (CC BY-NC-SA 4.0), the [Digitized Sky Survey](https://archive.stsci.edu/publishing/data-use) (CC BY-NC-SA 4.0 from STScI, for non-profit use, and ODbL 1.0 on the CDS color survey) and [Pan-STARRS DR1](http://panstarrs.stsci.edu/) (ODbL 1.0), both colored by CDS. [tools/previews](tools/previews/README.md#sources) has the details, and the app credits each picture where it shows it. Its **Credits** page, linked from the bottom of **Horizon**, lists every source and package with its credit line and license, kept in `src/data/credits.js`.

## Cloud and temperature forecast

[Weather data by Open-Meteo.com](https://open-meteo.com/), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with cloud averaged over each night's dark hours, temperature made into the largest drop in them, and haze made into [transparency](docs/targets.md#cloud-transparency-and-seeing-by-the-hour). The haze is from the [Copernicus Atmosphere Monitoring Service](https://atmosphere.copernicus.eu/) (CAMS), also CC BY 4.0, and reaches the app through Open-Meteo. Open-Meteo is free for non-commercial use without a key.

The seeing is from the seeing index of Canada's regional weather model, through [MSC GeoMet](https://eccc-msc.github.io/open-data/en/). Data Source: Environment and Climate Change Canada, under its [Data Services End-use Licence](https://eccc-msc.github.io/open-data/en/licence/). It needs no key. Its [usage policy](https://eccc-msc.github.io/open-data/en/usage-policy/) asks an application that makes 86,400 requests a day or more to get in touch. A winter night takes about 14, kept for 6 hours. Environment and Climate Change Canada doesn't endorse the app.

### Why Open-Meteo and not the National Weather Service

Checked on December 31, 2026:

- **Where:** the National Weather Service (NWS) covers the United States only. The app is for any site.
- **How far ahead:** the NWS goes about 7 days, and Open-Meteo 16, which planning several nights uses.
- **Haze:** Open-Meteo has it, for transparency. The NWS doesn't. Neither gives seeing, which comes from Canada's weather service.
- **What it takes:** Open-Meteo needs only a rounded position, with one request for cloud and temperature and one for haze. The NWS takes two requests to get to a forecast, and asks each program to identify itself.
- **Where it comes from:** Open-Meteo builds on several weather models, including the GFS of NOAA, the NWS's parent agency.

The NWS has its own strengths. Its data is free for any use, commercial too, and its forecast is on a 2.5 km grid that local forecasters adjust. In the United States, [weather.gov](https://www.weather.gov/) is a good second opinion on cloud.

## Target list

`src/data/targets.json` is adapted from [OpenNGC](https://github.com/mattiaverga/OpenNGC) by Mattia Verga and shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Other positions and sizes are from the catalogs of Sharpless (1959), Lynds (1965), van den Bergh (1966), Cederblad (1946), Rodgers, Campbell and Whiteoak (1960), Acker and others (1992), Dias and others (2002) and Green (2025), through [VizieR](https://vizier.cds.unistra.fr/), and from SIMBAD, both at CDS, Strasbourg. CDS states that VizieR data is free to use for science, and that commercial use depends on each catalog's origin. To change the list, edit `scripts/build-targets.mjs` and run `npm run targets`.

## Measured brightness

`src/data/signals.json` holds each target's brightness in Ha, OIII and SII, which the app scores with. It isn't part of the target list, and it isn't CC BY-SA: it is measured from the [Northern Sky Narrowband Survey](https://www.simg.de/nebulae3/dr0_2/) by Stefan Ziegenbalg and shared under the survey's license, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The file carries the credit. To change it, make the preview pack and run `npm run signals`, as [tools/previews](tools/previews/README.md#the-brightness-file) describes.
