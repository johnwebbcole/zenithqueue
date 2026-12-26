"""How bright things are: measuring each line, and turning lines into colors.

The scales here are the same for every target (D-28). Changing one changes every image, so run
measure and combine again for the whole list. Never set one to suit a single target.
"""

import numpy as np

from sky import ellipse

LINES = ("ha", "oiii", "sii")

# Mean brightness in Rayleighs that counts as a full signal of 1. About a quarter of the nebulae in
# the first 50 targets reach it.
FULL_SIGNAL = {"ha": 500, "oiii": 150, "sii": 80}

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


def measure(target, views):
    """Mean brightness of each line inside the target's outline, above the sky, in Rayleighs.

    `views` holds (field, lines) from the closest to the widest. The closest that holds the whole
    target is measured, and the widest gives the sky. With no angle on record, the brightest one
    is used, or a long thin nebula would be measured mostly beside itself.
    """
    size = target["sizeArcmin"]
    field, lines = next((v for v in views if v[0].short_arcmin >= size[0]), views[-1])
    known = target.get("angleDeg")
    angles = [known] if known is not None else ANGLES if size[0] != size[1] else [0]

    def inside(mask):
        values = {line: image[mask & ~np.isnan(image)] for line, image in lines.items()}
        return {line: float(v.mean()) for line, v in values.items() if v.size}

    angle = max(angles, key=lambda a: sum(inside(ellipse(field, size, a)).values()))
    wide, wide_lines = views[-1]
    around = ellipse(wide, size, angle)
    found = inside(ellipse(field, size, angle))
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
