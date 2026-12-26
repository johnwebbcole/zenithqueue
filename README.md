# ZenithQueue

Plans a night of astrophotography around your trees: which scope to set up, and what to shoot, in what order, before each target drops out of view.

Free, with no purchases or ads. Early development. The [design and build plan](zenithqueue-design.md) describes where it is going. So far it has the app shell, setting your site, the Observer Pro horizon import, and a list of the targets that are clear of the trees on a given night, for each scope.

## Using it

![Importing a tree line: the "Import mask" button on the Horizon screen, then a chart of the trees in every direction.](docs/media/import-mask.gif)

The [user guide](docs/README.md) shows each finished screen, step by step.

## Develop

```sh
npm install
npm run dev
npm test        # type check, then unit tests
npm run build
```

Source is JavaScript, strongly typed with JSDoc and checked by `npm run typecheck`. Nothing compiles from TypeScript.

## Personal data

Coordinates and tree lines never go in git. To load yours automatically in development, create `private/setup.json`; the folder and all `.hzn` files are ignored.

```json
{
  "site": { "name": "My yard", "lat": 0, "lon": 0, "elevM": 0, "tz": "America/Chicago" },
  "horizonFile": "/private/my-yard.hzn"
}
```

## Planned work

Planned work and findings are [GitHub issues](https://github.com/johnwebbcole/zenithqueue/issues), grouped into milestones by build phase.

## License

[MIT](LICENSE)

## Target list

`src/data/targets.json` is adapted from [OpenNGC](https://github.com/mattiaverga/OpenNGC) by Mattia Verga and shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Positions of objects outside OpenNGC are from SIMBAD, CDS, Strasbourg. To change the list, edit `scripts/build-targets.mjs` and run `npm run targets`.
