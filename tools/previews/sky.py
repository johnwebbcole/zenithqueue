"""Where things are: patches of sky, cropping one to another, and a target's outline."""

import math
from dataclasses import dataclass, replace

import numpy as np
from astropy.wcs import WCS


@dataclass(frozen=True)
class Field:
    """A patch of sky as a grid of pixels, north up and east left. Row 0 is the south edge."""

    ra: float  # degrees, J2000
    dec: float
    width: int  # pixels
    height: int
    arcsec: float  # per pixel

    @classmethod
    def for_frame(cls, ra, dec, frame_arcmin, width):
        """A camera's frame, drawn `width` pixels wide."""
        wide, high = frame_arcmin
        return cls(ra, dec, width, round(width * high / wide), wide * 60 / width)

    @property
    def shape(self):
        return self.height, self.width

    @property
    def short_arcmin(self):
        return min(self.shape) * self.arcsec / 60

    def grown(self, margin, at_least_arcmin=0):
        """The same grid with more around it, so its pixels still line up with this one's."""
        need = at_least_arcmin * 60 / self.arcsec
        across, up = (max(margin, math.ceil((need - n) / 2)) for n in (self.width, self.height))
        return replace(self, width=self.width + 2 * across, height=self.height + 2 * up)

    def header(self):
        """The grid in FITS terms. The projection is the flat one a camera makes."""
        return {
            "NAXIS": 2,
            "NAXIS1": self.width,
            "NAXIS2": self.height,
            "WCSAXES": 2,
            "CTYPE1": "RA---TAN",
            "CTYPE2": "DEC--TAN",
            "CRVAL1": self.ra,
            "CRVAL2": self.dec,
            "CRPIX1": (self.width + 1) / 2,
            "CRPIX2": (self.height + 1) / 2,
            "CDELT1": -self.arcsec / 3600,
            "CDELT2": self.arcsec / 3600,
            "CUNIT1": "deg",
            "CUNIT2": "deg",
        }

    def wcs(self):
        return WCS(self.header())


def crop(image, field, to):
    """Redraw `image`, which covers `field`, on the grid of `to`. Uncovered pixels are NaN.

    Goes through the sky and not by counting pixels, so it holds across 0h and for any scale.
    """
    rows, columns = np.indices(to.shape)
    x, y = field.wcs().world_to_pixel_values(*to.wcs().pixel_to_world_values(columns, rows))
    x, y = np.round(x, 6), np.round(y, 6)  # keeps lined-up pixels exact
    x0 = np.clip(np.floor(x).astype(int), 0, field.width - 2)
    y0 = np.clip(np.floor(y).astype(int), 0, field.height - 2)
    outside = (x < 0) | (y < 0) | (x > field.width - 1) | (y > field.height - 1)
    fx, fy = x - x0, y - y0
    if image.ndim == 3:
        fx, fy, outside = fx[..., None], fy[..., None], outside[..., None]
    south = image[y0, x0] * (1 - fx) + image[y0, x0 + 1] * fx
    north = image[y0 + 1, x0] * (1 - fx) + image[y0 + 1, x0 + 1] * fx
    return np.where(outside, np.nan, south * (1 - fy) + north * fy)


def ellipse(field, size_arcmin, angle_deg):
    """Which pixels are inside a target. The angle of its long side is north through east."""
    long, short = (max(side * 60 / field.arcsec / 2, 0.75) for side in size_arcmin)
    rows, columns = np.indices(field.shape)
    east, north = (field.width - 1) / 2 - columns, rows - (field.height - 1) / 2
    angle = math.radians(angle_deg)
    along = north * math.cos(angle) + east * math.sin(angle)
    across = east * math.cos(angle) - north * math.sin(angle)
    return (along / long) ** 2 + (across / short) ** 2 <= 1
