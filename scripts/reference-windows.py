#!/usr/bin/env python3
"""Work out dusk, dawn and clear windows with Astropy, to check the app against.

This shares no code with the app: it follows the rules in zenithqueue-design.md
(D-12, D-13, D-14) on its own. The only thing it reads from the app is where each
target is, from src/data/targets.json. If the app disagrees with it, find out
which side is wrong. Never adjust this script to match the app.

Run it from a virtual environment outside the repository:

    python3 -m venv /tmp/astropy && /tmp/astropy/bin/pip install astropy
    /tmp/astropy/bin/python scripts/reference-windows.py
"""

import json
from datetime import date, datetime, time, timedelta, timezone
from importlib.metadata import version
from pathlib import Path
from zoneinfo import ZoneInfo

import astropy.units as u
import numpy as np
from astropy.coordinates import AltAz, EarthLocation, SkyCoord, get_sun
from astropy.time import Time
from astropy.utils import iers

# Use the Earth orientation predictions that came with the install, and fail
# rather than guess for a date they don't cover.
iers.conf.auto_download = False
iers.conf.iers_degraded_accuracy = "error"

ROOT = Path(__file__).resolve().parent.parent
TARGETS = ROOT / "src/data/targets.json"
OUTPUT = ROOT / "src/core/fixtures/reference-windows.json"

# The published city center, never a real imaging site (D-49).
SITE = {"name": "Huntsville", "lat": 34.7304, "lon": -86.5861, "elevM": 190, "tz": "America/Chicago"}

# A made-up tree line (D-49), with one tall block in the southeast to split a window.
MASK = [
    {"az": az, "alt": alt}
    for az, alt in [
        (0, 20), (45, 15), (90, 25), (135, 20), (145, 65),
        (160, 65), (170, 20), (225, 35), (270, 25), (315, 15),
    ]
]

RULES = {"sunAltitudeDeg": -18, "marginDeg": 2, "minAltDeg": 30, "stepMinutes": 5}

# Without a pressure Astropy leaves out refraction. The app's altitudes include it.
# These are ordinary standard conditions.
ATMOSPHERE = {"pressureHPa": 1010, "temperatureC": 10, "relativeHumidity": 0.5, "wavelengthMicron": 0.55}

IDS = [
    "m8",       # low in the south
    "ngc7293",  # low in the south, the other season
    "m81",      # circumpolar
    "ic1805",   # circumpolar
    "ngc7635",  # just before 0h right ascension
    "m31",      # just after 0h right ascension
    "ic405",    # passes near the zenith
    "m57",      # passes near the zenith, the other season
    "ngc2237",  # two windows behind the mask
    "m1",       # high, passes over the mask's tall block
]

DATES = ["2027-01-08", "2027-07-15"]  # evening dates, winter and summer

LOCATION = EarthLocation(lat=SITE["lat"] * u.deg, lon=SITE["lon"] * u.deg, height=SITE["elevM"] * u.m)


def instants(start, count, step):
    return [start + i * step for i in range(count)]


def iso(moment):
    return (moment + timedelta(milliseconds=500)).strftime("%Y-%m-%dT%H:%M:%SZ")


def darkness(evening):
    """Dusk and dawn: when the sun's true altitude crosses -18 degrees."""
    zone = ZoneInfo(SITE["tz"])
    noon = datetime.combine(date.fromisoformat(evening), time(12), zone).astimezone(timezone.utc)
    moments = instants(noon, 24 * 60 + 1, timedelta(minutes=1))
    times = Time(moments)
    # No pressure here: twilight is defined without refraction.
    sun = get_sun(times).transform_to(AltAz(obstime=times, location=LOCATION)).alt.deg
    above = sun - RULES["sunAltitudeDeg"]

    def crossing(i):
        fraction = above[i] / (above[i] - above[i + 1])
        return moments[i] + fraction * (moments[i + 1] - moments[i])

    dusk = next(i for i in range(len(above) - 1) if above[i] > 0 >= above[i + 1])
    dawn = next(i for i in range(dusk + 1, len(above) - 1) if above[i] <= 0 < above[i + 1])
    return crossing(dusk), crossing(dawn)


def windows(target, dusk, dawn):
    """Runs of 5-minute clock times when the target is clear of the trees and the floor."""
    step = RULES["stepMinutes"] * 60
    first = int(np.ceil(dusk.timestamp() / step))
    last = int(np.floor(dawn.timestamp() / step))
    moments = [datetime.fromtimestamp(n * step, timezone.utc) for n in range(first, last + 1)]
    times = Time(moments)
    frame = AltAz(
        obstime=times,
        location=LOCATION,
        pressure=ATMOSPHERE["pressureHPa"] * u.hPa,
        temperature=ATMOSPHERE["temperatureC"] * u.deg_C,
        relative_humidity=ATMOSPHERE["relativeHumidity"],
        obswl=ATMOSPHERE["wavelengthMicron"] * u.um,
    )
    seen = SkyCoord(ra=target["ra"] * u.deg, dec=target["dec"] * u.deg, frame="icrs").transform_to(frame)
    trees = np.interp(seen.az.deg, [p["az"] for p in MASK], [p["alt"] for p in MASK], period=360)
    clear = seen.alt.deg >= np.maximum(trees + RULES["marginDeg"], RULES["minAltDeg"])

    found = []
    for i, moment in enumerate(moments):
        if not clear[i]:
            continue
        if i == 0 or not clear[i - 1]:
            found.append({"start": iso(moment)})
        found[-1]["end"] = iso(moment)
    return found


def main():
    catalog = {t["id"]: t for t in json.loads(TARGETS.read_text(encoding="utf-8"))["targets"]}
    nights = []
    for evening in DATES:
        dusk, dawn = darkness(evening)
        nights.append(
            {
                "date": evening,
                "dusk": iso(dusk),
                "dawn": iso(dawn),
                "targets": [
                    {
                        "id": i,
                        "ra": catalog[i]["ra"],
                        "dec": catalog[i]["dec"],
                        "windows": windows(catalog[i], dusk, dawn),
                    }
                    for i in IDS
                ],
            }
        )
    reference = {
        "generatedBy": "scripts/reference-windows.py",
        "versions": {name: version(name) for name in ["astropy", "astropy-iers-data", "pyerfa", "numpy"]},
        "inputs": {"site": SITE, "mask": MASK, "rules": RULES, "atmosphere": ATMOSPHERE},
        "nights": nights,
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(reference, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
