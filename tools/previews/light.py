"""How bright things are: measuring each line, and turning lines into colors.

The scales here are the same for every target (D-28). Never set one to suit a single target.
README.md says which stages to run again after a change, always for the whole list.
"""

import math

import numpy as np

from sky import ellipse

LINES = ("ha", "oiii", "sii")

# Brightness of a target's bright part, in Rayleighs, that counts as a full signal of 1. About a
# quarter of the 92 nebulae measured in the full list reach it, so the rest still spread out below:
# the top quarter starts at 642, 174 and 84 R. Set all three by that rule, never to suit one target.
FULL_SIGNAL = {"ha": 650, "oiii": 175, "sii": 85}

# What counts as the bright part (D-43): the brightest quarter of the outline, without the last
# fiftieth, where leftover stars are. The mean of the whole outline marks down a large nebula for
# the empty sky in it, and changes about twice as much with how roomy the published size is.
BRIGHT_FROM, BRIGHT_TO = 0.75, 0.98
# Averaged over this much first, so that noise and single pixels don't pass for the bright part.
# The survey resolves about 10 arcseconds. Much more than this would blur away small planetaries.
SMOOTH_ARCSEC = 30

# Brightness in Rayleighs drawn as full white, and where the curve bends from straight to
# logarithmic. One fixed curve, so the same brightness is always the same shade.
WHITE = {"ha": 1500, "oiii": 600, "sii": 300}
BEND = {"ha": 75, "oiii": 30, "sii": 15}

# Red, green and blue for each pair of lines a filter passes (D-27).
CHANNELS = {
    frozenset({"ha", "oiii"}): ("ha", "oiii", "oiii"),
    frozenset({"sii", "oiii"}): ("sii", "oiii", "oiii"),
    frozenset({"hb", "sii"}): ("sii", "hb", "hb"),
}
HUBBLE = ("sii", "ha", "oiii")

ANGLES = range(0, 180, 15)
SKY_BLOCK_ARCMIN = 2


def plan(filters):
    """What to draw for a wheel of filters: `key`, `name` and `channels`, with None for broadband."""
    drawn = []
    for f in filters:
        if "broadband" in f["passes"]:
            drawn.append({"key": f["id"], "name": "broadband", "channels": None})
        elif channels := CHANNELS.get(frozenset(f["passes"])):
            drawn.append({"key": f["id"], "name": "-".join(f["passes"]), "channels": channels})
    for one in filters:
        for two in filters:
            if set(one["passes"]) == {"ha", "oiii"} and "sii" in two["passes"]:
                drawn.append({"key": f"{one['id']}+{two['id']}", "name": "sii-ha-oiii", "channels": HUBBLE})
    return drawn


def sky_level(image, field, target_mask):
    """The empty sky around a target: the darkest tenth of 2-arcminute blocks.

    Blocks, because the darkest tenth of single pixels would be noise and not sky.
    """
    side = max(1, round(SKY_BLOCK_ARCMIN * 60 / field.arcsec))
    rows, columns = (n // side for n in field.shape)

    def blocks(values):
        cut = values[: rows * side, : columns * side]
        return cut.reshape(rows, side, columns, side).swapaxes(1, 2).reshape(rows * columns, -1)

    pixels = blocks(image)
    whole = ~np.isnan(pixels).any(axis=1)
    clear = whole & ~blocks(target_mask).any(axis=1)
    use = clear if clear.any() else whole
    return float(np.percentile(pixels[use].mean(axis=1), 10)) if use.any() else None


def smooth(image, side):
    """Each pixel averaged with its neighbors in a square of `side` pixels, an odd number.

    Missing pixels are left out of the averages and stay missing.
    """
    known = ~np.isnan(image)

    def total(values):
        for axis in (0, 1):
            before = [(0, 0), (0, 0)]
            before[axis] = (side // 2 + 1, side // 2)
            running = np.cumsum(np.pad(values, before), axis=axis)
            ends = np.arange(side, running.shape[axis])
            values = running.take(ends, axis) - running.take(ends - side, axis)
        return values

    sums = total(np.where(known, image, 0).astype(float))
    return np.where(known, sums / np.maximum(total(known.astype(float)), 1), np.nan)


def bright_part(values):
    """The mean of the brightest quarter, without the very brightest."""
    first = min(int(len(values) * BRIGHT_FROM), len(values) - 1)
    last = max(math.ceil(len(values) * BRIGHT_TO), first + 1)
    return float(np.sort(values)[first:last].mean())


def measure(target, views, whole=False):
    """How bright the bright part of the target is in each line, above the sky, in Rayleighs.
    With `whole`, the mean of its whole outline instead.

    `views` holds (field, lines) from the closest to the widest. The closest that holds the whole
    target is measured, and the widest gives the sky. With no angle on record, the one whose
    outline holds the most light is used, or a long thin nebula would be measured mostly beside itself.
    """
    size = target["sizeArcmin"]
    field, lines = next((v for v in views if v[0].short_arcmin >= size[0]), views[-1])
    known = target.get("angleDeg")
    angles = [known] if known is not None else ANGLES if size[0] != size[1] else [0]

    def inside(mask, images, level):
        values = {line: image[mask & ~np.isnan(image)] for line, image in images.items()}
        return {line: float(level(v)) for line, v in values.items() if v.size}

    angle = max(angles, key=lambda a: sum(inside(ellipse(field, size, a), lines, np.mean).values()))
    wide, wide_lines = views[-1]
    around = ellipse(wide, size, angle)
    outline = ellipse(field, size, angle)
    if whole:
        found = inside(outline, lines, np.mean)
    else:
        side = 2 * round((SMOOTH_ARCSEC / field.arcsec - 1) / 2) + 1  # odd, so that nothing shifts
        found = inside(outline, {line: smooth(image, max(1, side)) for line, image in lines.items()}, bright_part)
    sky = {line: sky_level(wide_lines[line], wide, around) for line in found}
    return {line: found[line] - sky[line] for line in found if sky[line] is not None}


def signal(measured):
    """Each line's brightness from 0 to 1, in step with the light up to a full signal."""
    return {line: min(1, max(0, value / FULL_SIGNAL[line])) for line, value in measured.items()}


def shade(rayleighs, line):
    """0 to 1 on the line's fixed curve. Missing pixels are black."""
    curve = np.arcsinh(np.maximum(np.nan_to_num(rayleighs), 0) / BEND[line])
    return np.minimum(curve / np.arcsinh(WHITE[line] / BEND[line]), 1)


def combine(lines, channels, hb_per_ha):
    """A color image from three lines. Hb is a fixed share of Ha, on Ha's scale."""

    def channel(line):
        return shade(lines["ha"] * hb_per_ha, "ha") if line == "hb" else shade(lines[line], line)

    return np.round(np.dstack([channel(line) for line in channels]) * 255).astype(np.uint8)
