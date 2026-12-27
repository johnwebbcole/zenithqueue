"""Where images come from. Swap a source by writing another `Source` and naming it below.

Use only sources whose license is in the table under "Releasing it" in zenithqueue-design.md.
"""

import io
import json
import time
import urllib.error
import urllib.parse
import urllib.request

import numpy as np
from astropy.io import fits
from PIL import Image, UnidentifiedImageError

HIPS2FITS = "https://alasky.cds.unistra.fr/hips-image-services/hips2fits"
# Says what is calling and nothing about who.
USER_AGENT = "sky-preview-maker/1.0"
PAUSE_S = 1
TRIES = 3
MOST_BYTES = 200_000_000


class FetchError(Exception):
    """An image could not be had, or was not what was asked for."""


def read_fits(data, field):
    """One line's brightness, as rows from south to north."""
    if not data.startswith(b"SIMPLE"):
        raise FetchError("the reply is not a FITS image")
    try:
        with fits.open(io.BytesIO(data), memmap=False) as hdus:
            image = np.asarray(hdus[0].data, dtype=np.float32)
    except (OSError, ValueError, TypeError) as error:
        raise FetchError(f"the FITS image can't be read: {error}") from error
    return checked(image, field.shape)


def read_picture(data, field):
    """A color picture, as rows from south to north."""
    try:
        with Image.open(io.BytesIO(data), formats=["JPEG", "PNG"]) as picture:
            colors = np.asarray(picture.convert("RGB"), dtype=np.float32)
    except (OSError, UnidentifiedImageError, Image.DecompressionBombError) as error:
        raise FetchError(f"the picture can't be read: {error}") from error
    return checked(colors[::-1], (*field.shape, 3))


def checked(image, shape):
    if image.shape != shape:
        raise FetchError(f"the image is {image.shape}, not {shape}")
    return image


def download(url):
    """Get one address slowly and politely, trying again only when that could help."""
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    for attempt in range(1, TRIES + 1):
        time.sleep(PAUSE_S)
        try:
            with urllib.request.urlopen(request, timeout=120) as reply:
                data = reply.read(MOST_BYTES + 1)
            if len(data) > MOST_BYTES:
                raise FetchError("the reply is too large")
            return data
        except urllib.error.HTTPError as error:
            if error.code < 500 and error.code != 429:
                raise FetchError(f"the server answered {error.code}") from error
            problem = error
        except OSError as error:
            problem = error
        if attempt < TRIES:
            time.sleep(10 * attempt)
    raise FetchError(f"no answer after {TRIES} tries: {problem}")


class Source:
    """An image source, with what its license asks to be recorded beside each image."""

    def __init__(self, id, name, credit, license, license_url, url, covers):
        self.id = id
        self.name = name
        self.credit = credit
        self.license = license
        self.license_url = license_url
        self.url = url
        self.covers = covers  # declination in degrees -> bool

    def fetch(self, name, field, line=None):
        """Pixels covering `field`: one line in Rayleighs, or red, green and blue from 0 to 255.

        `name` labels the download in the cache. Raises FetchError.
        """
        raise NotImplementedError


class HipsSource(Source):
    """A sky survey on the CDS server, which cuts out just the part asked for."""

    cache = None  # folder for downloads, set by the command line

    def __init__(self, hips, **about):
        super().__init__(**about)
        self.hips = hips  # one survey id, or one for each line

    def fetch(self, name, field, line=None):
        query = {
            "hips": self.hips[line] if line else self.hips,
            "wcs": json.dumps(field.header()),
            "format": "fits" if line else "jpg",
        }
        url = f"{HIPS2FITS}?{urllib.parse.urlencode(query)}"
        read = read_fits if line else read_picture
        # A folder for each download, holding the image and the address it came from.
        folder = self.cache / "-".join([name, self.id, *([line] if line else [])])
        image, address = folder / "image", folder / "address.txt"
        if image.exists() and address.exists() and address.read_text() == url:
            return read(image.read_bytes(), field)
        data = download(url)
        pixels = read(data, field)
        folder.mkdir(parents=True, exist_ok=True)
        address.unlink(missing_ok=True)
        image.write_bytes(data)
        address.write_text(url)  # last, so a half-written download is never trusted
        return pixels


NARROWBAND = HipsSource(
    {
        "ha": "simg.de/P/NSNS/DR0_2/halpha",
        "oiii": "simg.de/P/NSNS/DR0_2/oiii",
        "sii": "simg.de/P/NSNS/DR0_2/sii",
    },
    id="nsns",
    name="Northern Sky Narrowband Survey, DR0.2",
    credit=(
        "Northern Sky Narrowband Survey by Stefan Ziegenbalg, https://doi.org/10.3847/2515-5172/adfec7, "
        "cropped and colored. Calibrated with data from the Wisconsin H-Alpha Mapper (WHAM)."
    ),
    license="CC BY-NC-SA 4.0",
    license_url="https://creativecommons.org/licenses/by-nc-sa/4.0/",
    url="https://www.simg.de/nebulae3/dr0_2/",
    covers=lambda dec: dec >= -16,  # D-29
)

# Two sets of terms apply. STScI's data use policy covers the plates and what is derived from them,
# for non-profit use only, and the CDS record marks its color survey ODbL-1.0.
DSS = HipsSource(
    "CDS/P/DSS2/color",
    id="dss",
    name="Digitized Sky Survey, colored by CDS",
    credit=(
        "The Digitized Sky Surveys were produced at the Space Telescope Science Institute under U.S. "
        "Government grant NAG W-2166, from photographic data obtained using the Oschin Schmidt Telescope "
        "on Palomar Mountain and the UK Schmidt Telescope. Digitized Sky Survey - STScI/NASA, Colored & "
        "Healpixed by CDS. Cropped. Plates copyright UK SERC/PPARC, the Anglo-Australian Observatory Board, "
        "the California Institute of Technology and AURA. CDS marks its color survey ODbL 1.0, "
        "https://opendatacommons.org/licenses/odbl/1-0/"
    ),
    license="CC BY-NC-SA 4.0 (STScI), ODbL 1.0 (CDS)",
    license_url="https://creativecommons.org/licenses/by-nc-sa/4.0/",
    url="https://archive.stsci.edu/publishing/data-use",
    covers=lambda dec: True,
)

PANSTARRS = HipsSource(
    "CDS/P/PanSTARRS/DR1/color-i-r-g",
    id="panstarrs",
    name="Pan-STARRS DR1, colored by CDS",
    credit=(
        "Pan-STARRS DR1 color (i, r, g) by the PS1 Science Consortium. Images from the Mikulski Archive "
        "for Space Telescopes (MAST) at STScI, colored by T. Boch, CDS (CNRS/Universite de Strasbourg). Cropped."
    ),
    license="ODbL 1.0",
    license_url="https://opendatacommons.org/licenses/odbl/1-0/",
    url="http://panstarrs.stsci.edu/",
    covers=lambda dec: dec > -30,
)

BROADBAND = [PANSTARRS, DSS]


# The longest target, in arcminutes, that Pan-STARRS shows well. Other types never use it.
SHARP_UP_TO = {"planetary": 5, "snr": 5, "galaxy": 27, "cluster": 27}


def broadband_for(target, frame_width_arcmin, choices=BROADBAND):
    """Pan-STARRS is the sharper, but its processing took out glows wider than a few arcminutes,
    which hollows out larger nebulae, and it draws hydrogen green. So it is only for a close look
    at small targets. Everything else gets the Digitized Sky Survey.
    """
    sharp, wide = choices
    small = target["sizeArcmin"][0] <= SHARP_UP_TO.get(target["type"], 0)
    return sharp if small and frame_width_arcmin <= 60 and sharp.covers(target["dec"]) else wide
