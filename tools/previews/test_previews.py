"""Tests on small made-up images. Nothing here goes online.

    npm run test:previews
"""

import json
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))

import light  # noqa: E402
import previews  # noqa: E402
import sources  # noqa: E402
from sky import Field, crop, ellipse  # noqa: E402

GEAR = {
    "hbPerHa": 0.35,
    "rigs": [
        {
            "id": "f4",
            "frameArcmin": [187.0, 125.0],
            "filters": [
                {"id": "dark", "name": "Dark", "passes": []},
                {"id": "pro", "name": "Pro", "passes": ["broadband"]},
                {"id": "duo", "name": "Duo", "passes": ["ha", "oiii"]},
                {"id": "hb-sii", "name": "Hb/SII", "passes": ["hb", "sii"]},
                {"id": "sii-oiii", "name": "SII/OIII", "passes": ["sii", "oiii"]},
            ],
        }
    ],
}
FILTERS = GEAR["rigs"][0]["filters"]


def target(**changes):
    return {"id": "t", "type": "emission", "ra": 80.0, "dec": 30.0, "sizeArcmin": [20, 10], **changes}


def with_stars(field, places, spread=2.0):
    """A made-up sky: one round blob at each (ra, dec)."""
    y, x = np.indices(field.shape)
    sky = np.zeros(field.shape)
    for ra, dec in places:
        px, py = field.wcs().world_to_pixel_values(ra, dec)
        sky += np.exp(-((x - px) ** 2 + (y - py) ** 2) / (2 * spread**2))
    return sky


def center_of_light(image):
    y, x = np.indices(image.shape)
    return (x * image).sum() / image.sum(), (y * image).sum() / image.sum()


class Cropping(unittest.TestCase):
    def test_matches_the_frame_within_a_pixel(self):
        frame = Field.for_frame(80, 30, [187.0, 125.0], 500)
        ra_w, dec_s = frame.wcs().pixel_to_world_values(-0.5, -0.5)
        ra_e, dec_n = frame.wcs().pixel_to_world_values(frame.width - 0.5, frame.height - 0.5)
        pixel = frame.arcsec / 60
        self.assertAlmostEqual(frame.width * pixel, 187, delta=pixel)
        self.assertAlmostEqual(frame.height * pixel, 125, delta=pixel)
        self.assertAlmostEqual((dec_n - dec_s) * 60, 125, delta=2 * pixel)
        self.assertGreater(ra_w, ra_e)  # east is on the left

    def test_puts_a_star_where_the_frame_would(self):
        wide = Field(80, 30, 400, 300, 30.0)
        frame = Field.for_frame(80, 30, [60.0, 40.0], 200)
        star = (80.2, 30.1)
        got = center_of_light(crop(with_stars(wide, [star]), wide, frame))
        want = frame.wcs().world_to_pixel_values(*star)
        np.testing.assert_allclose(got, want, atol=1)

    def test_crosses_0h_right_ascension(self):
        wide = Field(359.95, 40, 400, 300, 30.0)
        frame = Field.for_frame(359.95, 40, [60.0, 40.0], 200)
        stars = [(359.7, 40.0), (0.2, 40.0)]
        cut = crop(with_stars(wide, stars), wide, frame)
        self.assertFalse(np.isnan(cut).any())
        for star in stars:
            px, py = (round(float(v)) for v in frame.wcs().world_to_pixel_values(*star))
            self.assertGreater(cut[py, px], 0.8)

    def test_marks_what_the_image_does_not_cover(self):
        small = Field(80, 30, 50, 50, 30.0)
        cut = crop(np.ones(small.shape), small, Field(80, 30, 100, 100, 30.0))
        self.assertTrue(np.isnan(cut[0, 0]))
        self.assertEqual(cut[50, 50], 1)

    def test_keeps_color(self):
        field = Field(80, 30, 20, 10, 30.0)
        colors = np.dstack([np.full(field.shape, c) for c in (10, 20, 30)])
        np.testing.assert_allclose(crop(colors, field, field)[5, 5], [10, 20, 30])


class Measuring(unittest.TestCase):
    field = Field(80, 30, 200, 160, 30.0)

    def measure(self, glow, t=None):
        lines = {line: glow for line in light.LINES}
        return light.measure(t or target(), [(self.field, lines)])

    def glow(self, brightness, angle=0.0, sky=0.0, size=(20, 10)):
        return sky + brightness * ellipse(self.field, size, angle)

    def test_twice_as_bright_is_twice_the_signal(self):
        one, two = (light.signal(self.measure(self.glow(b)))["oiii"] for b in (3.0, 6.0))
        self.assertGreater(one, 0)
        self.assertAlmostEqual(two / one, 2, places=6)

    def test_background_makes_no_difference(self):
        self.assertAlmostEqual(self.measure(self.glow(5.0, sky=40.0))["ha"], 5.0, places=6)

    def test_uses_the_known_angle(self):
        glow, thin = self.glow(5.0, angle=90, size=(40, 6)), {"sizeArcmin": [40, 6]}
        across = self.measure(glow, target(angleDeg=0, **thin))["ha"]
        along = self.measure(glow, target(angleDeg=90, **thin))["ha"]
        self.assertAlmostEqual(along, 5.0, places=6)
        self.assertLess(across, 4)

    def test_finds_an_unknown_angle(self):
        found = self.measure(self.glow(5.0, angle=60, size=(40, 6)), target(sizeArcmin=[40, 6]))
        self.assertAlmostEqual(found["ha"], 5.0, places=6)

    def test_angle_runs_from_north_through_east(self):
        mask = ellipse(self.field, (40, 6), 45)
        y, x = np.nonzero(mask)
        ra, dec = self.field.wcs().pixel_to_world_values(x[np.argmax(y)], y.max())
        self.assertGreater(dec, 30)
        self.assertGreater(ra, 80)

    def test_a_bright_ridge_beats_an_even_glow_of_the_same_total(self):
        # D-41: half of a wide outline is empty, and the other half is twice as bright.
        wide = target(sizeArcmin=[60, 50], angleDeg=0)
        whole = ellipse(self.field, (60, 50), 0)
        ridge = whole & (np.indices(self.field.shape)[1] < self.field.width / 2)
        even, ridged = self.measure(5.0 * whole, wide)["ha"], self.measure(10.0 * ridge, wide)["ha"]
        self.assertAlmostEqual(even, 5.0, places=6)
        self.assertAlmostEqual(ridged, 10.0, delta=0.5)

    def test_a_roomier_outline_changes_little(self):
        glow = self.glow(100.0, size=(20, 16))
        snug, roomy = (self.measure(glow, target(sizeArcmin=s, angleDeg=0))["ha"] for s in ([20, 16], [30, 24]))
        self.assertGreater(roomy, 0.9 * snug)

    def test_a_hot_pixel_or_leftover_star_changes_little(self):
        fine = Field(80, 30, 400, 300, 5.0)
        shape = ellipse(fine, (20, 10), 0)
        y, x = np.indices(fine.shape)
        dot = 50_000.0 * ((x == 200) & (y == 150))
        star = 5_000 * np.exp(-((x - 200) ** 2 + (y - 150) ** 2) / (2 * 3.0**2))  # 35 arcseconds wide
        for spot in (dot, star):
            lines = {line: 100.0 * shape + spot for line in light.LINES}
            self.assertAlmostEqual(light.measure(target(angleDeg=0), [(fine, lines)])["ha"], 100, delta=5)

    def test_a_line_beside_missing_data_is_still_measured(self):
        glow = self.glow(5.0)
        glow[:, 100:] = np.nan
        self.assertAlmostEqual(self.measure(glow, target(angleDeg=0))["ha"], 5.0, places=6)

    def test_a_target_smaller_than_a_pixel_has_a_number(self):
        found = self.measure(self.glow(5.0, size=(0.2, 0.2)), target(sizeArcmin=[0.2, 0.2]))["ha"]
        self.assertGreater(found, 0)

    def test_all_dark_scores_nothing(self):
        self.assertEqual(light.signal(self.measure(np.zeros(self.field.shape))), {line: 0 for line in light.LINES})

    def test_empty_sky_has_no_signal(self):
        noise = np.random.default_rng(1).normal(0, 1, self.field.shape)
        measured = light.signal(self.measure(noise))
        for line in light.LINES:
            self.assertGreaterEqual(measured[line], 0)
            self.assertLess(measured[line], 0.02)

    def test_signal_stays_within_0_and_1(self):
        self.assertEqual(light.signal({"ha": 1e6, "oiii": -4.0, "sii": 0.0}), {"ha": 1, "oiii": 0, "sii": 0})

    def test_no_data_gives_no_number(self):
        self.assertEqual(self.measure(np.full(self.field.shape, np.nan)), {})


class Combining(unittest.TestCase):
    def lines(self, **values):
        return {line: np.full((4, 6), float(values.get(line, 0))) for line in light.LINES}

    def lit(self, key, **values):
        """Which of red, green and blue have light."""
        channels = {p["key"]: p["channels"] for p in light.plan(FILTERS)}[key]
        pixel = light.combine(self.lines(**values), channels, 0.35)[0, 0]
        return "".join(name for name, value in zip("rgb", pixel) if value > 0)

    def test_channels_land_where_the_design_puts_them(self):
        bright = 200
        for key, want in {
            "duo": {"ha": "r", "oiii": "gb", "sii": ""},
            "sii-oiii": {"sii": "r", "oiii": "gb", "ha": ""},
            "hb-sii": {"sii": "r", "ha": "gb", "oiii": ""},
            "duo+hb-sii": {"sii": "r", "ha": "g", "oiii": "b"},
            "duo+sii-oiii": {"sii": "r", "ha": "g", "oiii": "b"},
        }.items():
            for line, channels in want.items():
                with self.subTest(key=key, line=line):
                    self.assertEqual(self.lit(key, **{line: bright}), channels)

    def test_makes_nothing_for_the_dark_filter(self):
        self.assertNotIn("dark", [p["key"] for p in light.plan(FILTERS)])

    def test_a_faint_target_stays_faint(self):
        def ha(value):
            return int(light.combine(self.lines(ha=value), ("ha", "oiii", "oiii"), 0.35)[0, 0, 0])

        self.assertLess(ha(2), ha(20) / 2)
        self.assertLess(ha(20), ha(200))

    def test_the_scale_ignores_the_rest_of_the_image(self):
        lines = self.lines(ha=10)
        alone = light.combine(lines, ("ha", "ha", "ha"), 0.35)[0, 0, 0]
        lines["ha"][3, 3] = 5000
        self.assertEqual(light.combine(lines, ("ha", "ha", "ha"), 0.35)[0, 0, 0], alone)

    def test_missing_pixels_are_black(self):
        self.assertEqual(light.combine(self.lines(ha=np.nan), ("ha",) * 3, 0.35).max(), 0)


class MadeUpSource(sources.Source):
    """One spot of light in the middle of every image."""

    def __init__(self, base, glow=50_000.0):
        self.glow = glow
        self.__dict__.update(vars(base))
        self.covers = base.covers

    def fetch(self, name, field, line=None):
        shape = field.shape if line else (*field.shape, 3)
        image = np.zeros(shape)
        image[field.height // 2, field.width // 2] = self.glow
        return image


class WholeRun(unittest.TestCase):
    def pack(self, *targets, glow=50_000.0):
        with tempfile.TemporaryDirectory() as folder:
            maker = previews.Maker(
                GEAR,
                Path(folder) / "work",
                Path(folder) / "pack",
                narrowband=MadeUpSource(sources.NARROWBAND, glow),
                broadband=[MadeUpSource(s) for s in sources.BROADBAND],
            )
            for stage in previews.STAGES:
                self.assertEqual(maker.run(stage, targets), [])
            pack = json.loads((Path(folder) / "pack/pack.json").read_text())
            for name, image in pack["images"].items():
                with Image.open(Path(folder) / "pack" / name) as picture:
                    self.assertEqual(picture.size, (image["width"], image["height"]))
            return pack

    KEYS = {"f4:pro", "f4:duo", "f4:hb-sii", "f4:sii-oiii", "f4:duo+hb-sii", "f4:duo+sii-oiii"}

    def test_a_northern_target_gets_the_survey(self):
        pack = self.pack(target())
        entry = pack["targets"]["t"]
        self.assertEqual(set(entry["previews"]), self.KEYS)
        self.assertEqual(pack["images"][entry["previews"]["f4:duo"]]["source"], "nsns")
        self.assertEqual(pack["images"][entry["previews"]["f4:pro"]]["kind"], "broadband")
        self.assertEqual(set(entry["signal"]), {"ha", "oiii", "sii"})
        self.assertNotIn("fallback", entry)

    def test_a_target_at_minus_24_gets_the_broadband_image(self):
        pack = self.pack(target(dec=-24.0))
        entry = pack["targets"]["t"]
        self.assertEqual(set(entry["previews"]), self.KEYS)
        self.assertEqual({pack["images"][f]["kind"] for f in entry["previews"].values()}, {"broadband"})
        self.assertIn("-16", entry["fallback"])
        self.assertNotIn("signal", entry)

    def test_a_nebula_the_survey_removed_gets_the_broadband_image(self):
        entry = self.pack(target(type="planetary"), glow=0)["targets"]["t"]
        self.assertIn("removed", entry["fallback"])
        self.assertNotIn("signal", entry)

    def test_noise_does_not_bring_back_a_nebula_the_survey_removed(self):
        # The bright part of noise is above the sky, so what is drawn goes by the whole outline.
        class Noisy(MadeUpSource):
            def fetch(self, name, field, line=None):
                image = super().fetch(name, field, line)
                return image + np.random.default_rng(2).normal(0, 3, image.shape) if line else image

        with tempfile.TemporaryDirectory() as folder:
            maker = previews.Maker(GEAR, Path(folder), Path(folder), Noisy(sources.NARROWBAND, 0), [])
            t = target(type="planetary")
            field, lines = maker.view(t, GEAR["rigs"][0], "ha"), {}
            for line in light.LINES:
                lines[line] = maker.to_measure(t, GEAR["rigs"][0], line)
            self.assertGreater(light.measure(t, [(field, lines)])["ha"], previews.LEAST_RAYLEIGHS)
            self.assertIn("removed", maker.measure(t))

    def test_a_galaxy_with_no_glow_keeps_the_survey(self):
        entry = self.pack(target(type="galaxy"), glow=0)["targets"]["t"]
        self.assertNotIn("fallback", entry)
        self.assertEqual(entry["signal"], {"ha": 0, "oiii": 0, "sii": 0})

    def test_every_image_has_its_source_credit_and_license(self):
        pack = self.pack(target(), target(id="south", dec=-24.0))
        for image in pack["images"].values():
            self.assertIn(image["source"], pack["sources"])
            self.assertTrue(image["credit"])
            self.assertTrue(image["license"])

    def test_the_digitized_sky_survey_carries_both_licenses(self):
        # STScI's terms cover the plates, and CDS marks its color survey separately.
        pack = self.pack(target(dec=-35.0))  # too far south for anything sharper
        dss = pack["sources"]["dss"]
        self.assertEqual(dss["license"], "CC BY-NC-SA 4.0 (STScI), ODbL 1.0 (CDS)")
        self.assertEqual(dss["licenseUrl"], "https://creativecommons.org/licenses/by-nc-sa/4.0/")
        self.assertEqual(dss["url"], "https://archive.stsci.edu/publishing/data-use")
        self.assertIn("https://opendatacommons.org/licenses/odbl/1-0/", dss["credit"])
        for holder in ("SERC/PPARC", "Anglo-Australian", "California Institute of Technology", "AURA"):
            self.assertIn(holder, dss["credit"])
        for image in pack["images"].values():
            self.assertEqual((image["license"], image["credit"]), (dss["license"], dss["credit"]))

    def test_one_failure_does_not_stop_the_rest(self):
        with tempfile.TemporaryDirectory() as folder:
            source = MadeUpSource(sources.NARROWBAND)
            source.fetch = lambda name, *_: (_ for _ in ()).throw(sources.FetchError("offline"))
            maker = previews.Maker(
                GEAR, Path(folder), Path(folder) / "pack", source, [MadeUpSource(s) for s in sources.BROADBAND]
            )
            self.assertEqual(maker.run("fetch", [target(), target(id="south", dec=-24.0)]), ["t"])


class Widening(unittest.TestCase):
    """The pictures reach past the frame, so it can be turned over them."""

    WIDE, HIGH = GEAR["rigs"][0]["frameArcmin"]
    DIAGONAL = (WIDE**2 + HIGH**2) ** 0.5

    def run_one(self, t):
        asked = {stage: [] for stage in previews.STAGES}
        stage = None

        class Noting(MadeUpSource):
            def fetch(self, name, field, line=None):
                asked[stage].append((name, field, line))
                return super().fetch(name, field, line)

        with tempfile.TemporaryDirectory() as folder:
            maker = previews.Maker(
                GEAR,
                Path(folder) / "work",
                Path(folder) / "pack",
                narrowband=Noting(sources.NARROWBAND),
                broadband=[Noting(s) for s in sources.BROADBAND],
            )
            for stage in previews.STAGES:
                self.assertEqual(maker.run(stage, [t]), [])
            pack = json.loads((Path(folder) / "pack/pack.json").read_text())
        return pack, asked

    def test_every_picture_covers_a_square_of_the_frames_diagonal(self):
        for t in (target(), target(dec=-24.0)):
            pack, _ = self.run_one(t)
            for name, image in pack["images"].items():
                with self.subTest(name=name):
                    self.assertEqual(image["width"], image["height"])
                    pixel = image["covers"][0] / image["width"]
                    self.assertEqual(image["covers"][0], image["covers"][1])
                    self.assertGreaterEqual(image["covers"][0], self.DIAGONAL - 0.01)
                    self.assertLess(image["covers"][0], self.DIAGONAL + 2 * pixel)
                    # The middle of it is still as sharp as the frame alone was.
                    self.assertLessEqual(pixel, self.WIDE / 999)

    def test_brightness_is_measured_on_the_same_sky_as_before(self):
        _, asked = self.run_one(target())
        before = Field.for_frame(80.0, 30.0, [self.WIDE, self.HIGH], 1000).grown(4, 1.3 * 20)
        self.assertEqual({(name, field) for name, field, _ in asked["measure"]}, {("t-f4", before)})

    def test_wide_downloads_do_not_overwrite_the_measured_ones(self):
        _, asked = self.run_one(target())
        fields = {}
        for name, field, line in asked["fetch"]:
            self.assertEqual(fields.setdefault((name, line), field), field)


class SouthOfALine(MadeUpSource):
    """A survey with no data below one declination, or above it with `north`."""

    def __init__(self, base, line, north=False):
        super().__init__(base)
        self.line, self.north = line, north

    def fetch(self, name, field, line=None):
        image = super().fetch(name, field, line)
        rows, columns = np.indices(field.shape)
        dec = field.wcs().pixel_to_world_values(columns, rows)[1]
        image[dec > self.line if self.north else dec < self.line] = np.nan
        return image


class Gaps(unittest.TestCase):
    """A picture that reaches past a survey's edge says so."""

    def pack(self, t, source):
        with tempfile.TemporaryDirectory() as folder:
            maker = previews.Maker(
                GEAR,
                Path(folder) / "work",
                Path(folder) / "pack",
                narrowband=source,
                broadband=[MadeUpSource(s) for s in sources.BROADBAND],
            )
            for stage in previews.STAGES:
                self.assertEqual(maker.run(stage, [t]), [])
            return json.loads((Path(folder) / "pack/pack.json").read_text())

    def marks(self, pack, kind):
        return {image.get("gap") for image in pack["images"].values() if image["kind"] == kind}

    def test_marks_a_picture_with_no_data_south_of_the_survey(self):
        pack = self.pack(target(dec=-15.6), SouthOfALine(sources.NARROWBAND, -16))
        self.assertEqual(
            self.marks(pack, "narrowband"),
            {"The narrowband survey stops at -16° declination, so the bottom of this picture is empty."},
        )
        self.assertEqual(self.marks(pack, "broadband"), {None})

    def test_a_gap_elsewhere_does_not_blame_the_edge(self):
        pack = self.pack(target(), SouthOfALine(sources.NARROWBAND, 31, north=True))
        self.assertEqual(self.marks(pack, "narrowband"), {"The narrowband survey has no data for part of this picture."})

    def test_a_whole_picture_is_not_marked(self):
        pack = self.pack(target(dec=-15.6), MadeUpSource(sources.NARROWBAND))
        for image in pack["images"].values():
            self.assertNotIn("gap", image)


class Downloading(unittest.TestCase):
    def test_refuses_a_download_that_is_not_the_image_asked_for(self):
        field = Field(80, 30, 20, 10, 30.0)
        for junk in (b"<html>Page unavailable</html>", b"\x80\x04\x95 pickle", b""):
            for read in (sources.read_fits, sources.read_picture):
                with self.subTest(junk=junk, read=read.__name__), self.assertRaises(sources.FetchError):
                    read(junk, field)

    def test_chooses_the_sharp_image_only_where_it_works(self):
        def chosen(rig_width, **changes):
            return sources.broadband_for(target(**changes), rig_width).id

        self.assertEqual(chosen(40, type="planetary", sizeArcmin=[3, 2]), "panstarrs")
        self.assertEqual(chosen(187, type="planetary", sizeArcmin=[3, 2]), "dss")
        self.assertEqual(chosen(40, type="planetary", sizeArcmin=[25, 25]), "dss")
        self.assertEqual(chosen(40, type="galaxy", sizeArcmin=[25, 25]), "panstarrs")
        self.assertEqual(chosen(40, type="galaxy", sizeArcmin=[178, 70]), "dss")
        self.assertEqual(chosen(40, sizeArcmin=[3, 2]), "dss")
        self.assertEqual(chosen(40, type="planetary", sizeArcmin=[3, 2], dec=-40), "dss")


if __name__ == "__main__":
    unittest.main()
