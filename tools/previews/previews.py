"""Draw each target as each filter on each scope would record it, and measure how bright it is.

    npm run previews                              every stage, every target
    npm run previews -- fetch --only m76,ic1805   one stage, two targets

See README.md beside this file.
"""

import argparse
import json
import math
import shutil
import subprocess
import sys
from dataclasses import replace
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))  # `python -I` leaves this out

import light  # noqa: E402
import sources  # noqa: E402
from sky import Field, crop  # noqa: E402

STAGES = ["fetch", "crop", "measure", "combine", "write"]

BROADBAND_WIDTH = 1000  # pixels across an image
NARROWBAND_ARCSEC = 5  # half the survey's detail, so finer pixels would hold nothing more
SPARE_PIXELS = 4  # fetched around each frame
GLOWING = {"emission", "planetary", "snr"}  # types that always shine in at least one line
LEAST_RAYLEIGHS = 1  # less than this in every line is nothing
SKY_ROOM = 1.3  # the widest view spans at least this many target lengths, to show empty sky
QUALITY = 60  # a square picture has twice the frame's pixels, and this holds the pack's size down
SOME_MISSING = 0.001  # a smaller share of a picture without data is not worth mentioning

NOTES = [
    "Previews are survey data, not photos through these filters.",
    "Each image covers a square as wide as the frame's diagonal, centered on the target, north up. "
    "covers is its width and height in arcminutes.",
    "Every image of a line uses the same brightness scale, so faint targets look faint.",
    "Hb is estimated as a fixed share of Ha, because the survey has no Hb map.",
    "signal is how bright the target's bright part is in each line, above the sky, from 0 to 1. "
    "rayleighs is the same before scaling.",
    "Targets with a fallback have no usable narrowband data, so every filter shows a broadband image.",
]


class StageError(Exception):
    """A stage can't be done for one target."""


class Maker:
    """Runs the stages. Each reads what the one before it saved in `work`."""

    def __init__(self, gear, work, pack, narrowband=sources.NARROWBAND, broadband=sources.BROADBAND):
        self.gear = gear
        self.work = work
        self.pack = pack
        self.narrowband = narrowband
        self.broadband = broadband
        # From the closest view to the widest.
        self.rigs = sorted(gear["rigs"], key=lambda rig: rig["frameArcmin"][0])

    def run(self, stage, targets):
        """Run one stage for each target. Returns the ids that failed."""
        failed = []
        for n, target in enumerate(targets, 1):
            label = f"{stage} {n}/{len(targets)} {target['id']}"
            try:
                print(f"{label}: {getattr(self, stage)(target)}", flush=True)
            except (sources.FetchError, StageError) as error:
                print(f"{label}: SKIPPED, {error}", flush=True)
                failed.append(target["id"])
        if stage == "write":
            self.write_pack([t for t in targets if t["id"] not in failed])
        return failed

    # What each target needs

    def has_lines(self, target):
        return self.narrowband.covers(target["dec"])

    def frame(self, target, rig, line):
        """The scope's own frame, north up, which sets how fine an image's pixels are."""
        wide = rig["frameArcmin"][0]
        width = min(BROADBAND_WIDTH, round(wide * 60 / NARROWBAND_ARCSEC)) if line else BROADBAND_WIDTH
        return Field.for_frame(target["ra"], target["dec"], rig["frameArcmin"], width)

    def picture(self, target, rig, line):
        """The grid an image is drawn on: a square as wide as the frame's diagonal, so that the frame
        can be turned over it to any angle (D-11).
        """
        frame = self.frame(target, rig, line)
        side = math.ceil(math.hypot(*rig["frameArcmin"]) * 60 / frame.arcsec)
        return replace(frame, width=side, height=side)

    def view(self, target, rig, line):
        """The grid a line is measured on: the frame and a little more, or a lot more to find the sky.

        Apart from the picture's, so that drawing a different picture changes no measurement.
        """
        room = SKY_ROOM * target["sizeArcmin"][0] if line and rig is self.rigs[-1] else 0
        return self.frame(target, rig, line).grown(SPARE_PIXELS, room)

    def wanted(self, target):
        """(rig, line, source) for each image to draw. A line of None is broadband."""
        for rig in self.rigs:
            yield rig, None, sources.broadband_for(target, rig["frameArcmin"][0], self.broadband)
            if self.has_lines(target):
                for line in light.LINES:
                    yield rig, line, self.narrowband

    def to_measure(self, target, rig, line):
        return self.narrowband.fetch(f"{target['id']}-{rig['id']}", self.view(target, rig, line), line)

    def fetched_for_drawing(self, target, rig, line):
        return self.picture(target, rig, line).grown(SPARE_PIXELS)

    def to_draw(self, target, rig, line, source):
        # Named apart from what is measured, so neither download replaces the other.
        return source.fetch(f"{target['id']}-{rig['id']}-wide", self.fetched_for_drawing(target, rig, line), line)

    def saved(self, target, name):
        path = self.work / target["id"] / name
        if not path.exists():
            raise StageError(f"{name} is missing, so run the earlier stages first")
        return path

    # The stages

    def fetch(self, target):
        used = []
        for rig, line, source in self.wanted(target):
            self.to_draw(target, rig, line, source)
            used.append(source.id)
            if line:
                self.to_measure(target, rig, line)
                used.append(source.id)
        reason = "" if self.has_lines(target) else ", too far south for narrowband"
        return ", ".join(f"{used.count(s)} from {s}" for s in dict.fromkeys(used)) + reason

    def crop(self, target):
        folder = self.work / target["id"]
        folder.mkdir(parents=True, exist_ok=True)
        gaps = []
        for rig, line, source in self.wanted(target):
            fetched = self.to_draw(target, rig, line, source)
            cut = crop(fetched, self.fetched_for_drawing(target, rig, line), self.picture(target, rig, line))
            np.save(folder / f"{rig['id']}-{line or 'broadband'}.npy", cut.astype(np.float32))
            missing = np.isnan(cut).mean()
            if missing > SOME_MISSING:
                gaps.append(f"{missing:.0%} of {rig['id']} {line or 'broadband'} has no data")
        return "; ".join(gaps) or "done"

    def measure(self, target):
        folder = self.work / target["id"]
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / "measured.json"
        if not self.has_lines(target):
            path.write_text("{}")
            return "not measured, too far south for narrowband"
        views = [
            (
                self.view(target, rig, "ha"),
                {line: self.to_measure(target, rig, line) for line in light.LINES},
            )
            for rig in self.rigs
        ]
        # By the whole outline: the bright part of nothing but noise is above the sky.
        glow = light.measure(target, views, whole=True)
        if target["type"] in GLOWING and all(v < LEAST_RAYLEIGHS for v in glow.values()):
            path.write_text("{}")
            return "the survey removed it as a star, so broadband will be used"
        measured = light.measure(target, views)
        path.write_text(json.dumps(measured))
        return ", ".join(f"{line} {value:.1f} R" for line, value in measured.items())

    def measured(self, target):
        """What `measure` found, empty when the survey is no use for this target."""
        return json.loads(self.saved(target, "measured.json").read_text())

    def drawings(self, target, rig):
        """(key, file name, channels) for each filter, all broadband where there are no lines."""
        usable = bool(self.measured(target))
        for p in light.plan(rig["filters"]):
            channels = p["channels"] if usable else None
            name = p["name"] if channels else "broadband"
            yield f"{rig['id']}:{p['key']}", f"{target['id']}-{rig['id']}-{name}.webp", channels

    def combine(self, target):
        files = set()
        for rig in self.rigs:
            for _, file, channels in self.drawings(target, rig):
                if file in files:
                    continue
                files.add(file)

                def cropped(name, rig=rig):
                    return np.load(self.saved(target, f"{rig['id']}-{name}.npy"), allow_pickle=False)

                if channels:
                    lines = {line: cropped(line) for line in light.LINES}
                    colors = light.combine(lines, channels, self.gear["hbPerHa"])
                else:
                    colors = np.clip(np.round(np.nan_to_num(cropped("broadband"))), 0, 255).astype(np.uint8)
                # Pictures start at the top, and these rows start in the south.
                path = self.work / target["id"] / file
                Image.fromarray(colors[::-1]).save(path, quality=QUALITY, method=6)
        return f"{len(files)} images"

    def write(self, target):
        """Check that everything the pack needs is there."""
        for rig in self.rigs:
            for _, file, _ in self.drawings(target, rig):
                self.saved(target, file)
        return "ready"

    def gap(self, target, rig, channels):
        """What to say under a narrowband picture that the survey has no data for in part, or None."""
        lines = {"ha" if line == "hb" else line for line in channels}  # Hb is drawn from Ha
        cut = [np.load(self.saved(target, f"{rig['id']}-{line}.npy"), allow_pickle=False) for line in lines]
        missing = np.logical_or.reduce(np.isnan(cut))
        if missing.mean() <= SOME_MISSING:
            return None
        grid = self.picture(target, rig, "ha")
        south_edge = target["dec"] - grid.height * grid.arcsec / 3600 / 2
        # Rows start in the south, so the upper half of the array is the top of the picture.
        if not self.narrowband.covers(south_edge) and not missing[grid.height // 2 :].any():
            return "The narrowband survey stops at -16° declination, so the bottom of this picture is empty."
        return "The narrowband survey has no data for part of this picture."

    def write_pack(self, targets):
        """Replace the pack with one holding just these targets."""
        folder = self.pack / "images"
        if folder.exists():
            shutil.rmtree(folder)
        folder.mkdir(parents=True)
        images, entries = {}, {}
        for target in targets:
            entry = entries[target["id"]] = {"previews": {}}
            if measured := self.measured(target):
                entry["signal"] = {k: round(v, 4) for k, v in light.signal(measured).items()}
                entry["rayleighs"] = {k: round(v, 2) for k, v in measured.items()}
            elif self.has_lines(target):
                entry["fallback"] = "The narrowband survey removed this small target as if it were a star."
            else:
                entry["fallback"] = "The narrowband survey stops at -16° declination."
            for rig in self.rigs:
                plain = sources.broadband_for(target, rig["frameArcmin"][0], self.broadband)
                for key, file, channels in self.drawings(target, rig):
                    name = f"images/{file}"
                    entry["previews"][key] = name
                    if name in images:
                        continue
                    source = self.narrowband if channels else plain
                    grid = self.picture(target, rig, "ha" if channels else None)
                    covers = [round(n * grid.arcsec / 60, 2) for n in (grid.width, grid.height)]
                    shutil.copyfile(self.saved(target, file), self.pack / name)
                    with Image.open(self.pack / name) as picture:
                        width, height = picture.size
                    images[name] = {
                        "kind": "narrowband" if channels else "broadband",
                        "source": source.id,
                        "credit": source.credit,
                        "license": source.license,
                        "width": width,
                        "height": height,
                        "covers": covers,
                    }
                    if channels and (gap := self.gap(target, rig, channels)):
                        images[name]["gap"] = gap
        used = {image["source"] for image in images.values()}
        pack = {
            "version": 1,
            "license": "Each image is shared under the license recorded beside it.",
            "notes": NOTES,
            "scale": {"fullSignal": light.FULL_SIGNAL, "white": light.WHITE, "bend": light.BEND},
            "hbPerHa": self.gear["hbPerHa"],
            "sources": {
                s.id: {
                    "name": s.name,
                    "credit": s.credit,
                    "license": s.license,
                    "licenseUrl": s.license_url,
                    "url": s.url,
                }
                for s in [self.narrowband, *self.broadband]
                if s.id in used
            },
            "images": images,
            "targets": entries,
        }
        (self.pack / "pack.json").write_text(json.dumps(pack, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
        size = sum(f.stat().st_size for f in self.pack.rglob("*") if f.is_file())
        print(f"\n{len(entries)} targets, {len(images)} images, {size / 1e6:.1f} MB in {self.pack}")


def main():
    parser = argparse.ArgumentParser(description="Make the filter preview pack.")
    parser.add_argument("stage", nargs="?", default="all", choices=["all", *STAGES])
    parser.add_argument("--only", help="target ids with commas between, such as m76,ic1805")
    args = parser.parse_args()

    exported = subprocess.run(
        ["node", str(ROOT / "scripts/export-gear.mjs")], capture_output=True, text=True, check=True
    )
    targets = json.loads((ROOT / "src/data/targets.json").read_text(encoding="utf-8"))["targets"]
    if args.only:
        ids = args.only.split(",")
        if unknown := set(ids) - {t["id"] for t in targets}:
            parser.error(f"no target called {', '.join(sorted(unknown))}")
        targets = [t for t in targets if t["id"] in ids]

    gear = json.loads(exported.stdout)
    for rig in gear["rigs"]:
        drawn = {p["key"] for p in light.plan(rig["filters"])}
        for f in rig["filters"]:
            if f["id"] not in drawn:
                why = f"no picture is defined for {', '.join(f['passes'])}" if f["passes"] else "it blocks all light"
                print(f"{rig['id']}: skipping {f['name']}, because {why}")

    sources.HipsSource.cache = HERE / "cache/downloads"
    maker = Maker(gear, HERE / "cache/work", HERE / "pack")
    failed = []
    for stage in STAGES if args.stage == "all" else [args.stage]:
        failed += maker.run(stage, [t for t in targets if t["id"] not in failed])
    if failed:
        sys.exit(f"\nSkipped: {', '.join(failed)}. The reasons are above.")


if __name__ == "__main__":
    main()
