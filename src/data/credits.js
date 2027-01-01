/**
 * Everyone whose work the app uses, credited as their license asks (D-35). The pack and the target
 * list name their sources by these ids, and credits.spec.js fails when one has no entry here.
 *
 * Copy each credit line from the source's own page, and set `checked` to the day it was read.
 */

/** @typedef {{ label: string, url: string }} Link */
/**
 * @typedef {object} Credit
 * @property {string} id
 * @property {'pictures' | 'targets' | 'stars' | 'compass' | 'forecast' | 'software'} group
 * @property {string} name
 * @property {string} gives  what the app has from it
 * @property {string[]} credit  the credit lines, in the source's words where it gives them
 * @property {Link[]} links  the source
 * @property {Link[]} licenses  its license or terms
 * @property {string} checked  the day these were read, as YYYY-MM-DD
 * @property {string} [note]  what couldn't be read or confirmed
 * @property {string} [package]  the npm package built into the app
 * @property {string[]} [parts]  other packages of the same source that come with it
 * @property {string} [notice]  the text its license says must travel with it
 */

/**
 * Where the preview pack can be downloaded by itself (D-35), or '' while it is nowhere. The page
 * that hosts it sets this (#25).
 */
export const PACK_DOWNLOAD = ''

const DAY = '2026-12-27'

/** @param {string} label  @param {string} url  @returns {Link} */
const link = (label, url) => ({ label, url })

const CC_BY_SA = link('CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/')
const CC_BY_NC_SA = link('CC BY-NC-SA 4.0', 'https://creativecommons.org/licenses/by-nc-sa/4.0/')
const ODBL = link('ODbL 1.0', 'https://opendatacommons.org/licenses/odbl/1-0/')
const CDS_TERMS = link('CDS terms of use', 'https://cds.unistra.fr/legals/')

/** @param {string} copyright */
const mit = (copyright) => `${copyright}

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`

/**
 * A catalog read through VizieR. None of their ReadMe files states a license.
 *
 * @param {string} id
 * @param {string} number  VizieR's, such as VII/9
 * @param {string} title
 * @param {string} reference  who wrote it and where
 * @param {string} gives
 * @returns {Credit}
 */
const catalog = (id, number, title, reference, gives) => ({
  id,
  group: 'targets',
  name: title,
  gives,
  credit: [`${reference}. CDS/VizieR ${number}.`],
  links: [link(`VizieR ${number}`, `https://vizier.cfa.harvard.edu/viz-bin/VizieR?-source=${number}`)],
  licenses: [CDS_TERMS],
  note: 'No license of its own is stated for this catalog. CDS says VizieR data is free to use for science, and that commercial use depends on where each catalog came from. Its page saying so was unavailable that day.',
  checked: DAY,
})

/** @type {Credit[]} */
export const CREDITS = [
  {
    id: 'nsns',
    group: 'pictures',
    name: 'Northern Sky Narrowband Survey, DR0.2',
    gives: 'The Ha, OIII and SII previews, cropped and colored, and each target’s brightness in those lines, measured and scaled.',
    credit: [
      'Northern Sky Narrowband Survey by Stefan Ziegenbalg, https://doi.org/10.3847/2515-5172/adfec7.',
      'The survey’s author writes: “I acknowledge the use of WHAM data for background correction and photometric calibration of the Hα data. The Wisconsin H-alpha Mapper (WHAM) and its H-alpha Sky Survey have been funded primarily by the National Science Foundation.”',
    ],
    links: [link('The survey', 'https://www.simg.de/nebulae3/dr0_2/')],
    licenses: [CC_BY_NC_SA, link('The survey’s licensing page', 'https://www.simg.de/licensing.html')],
    checked: DAY,
  },
  {
    id: 'dss',
    group: 'pictures',
    name: 'Digitized Sky Survey, colored by CDS',
    gives: 'Broadband previews. Cropped.',
    credit: [
      'The Digitized Sky Survey was produced at the Space Telescope Science Institute under U.S. Government grant NAG W–2166. The images of these surveys are based on photographic data obtained using the Oschin Schmidt Telescope on Palomar Mountain and the UK Schmidt Telescope. The plates were processed into the present compressed digital form with the permission of these institutions.',
      'Digitized Sky Survey - STScI/NASA, Colored & Healpixed by CDS.',
      'Plates copyright the UK SERC/PPARC, the Anglo-Australian Observatory Board, the California Institute of Technology and the Association of Universities for Research in Astronomy.',
    ],
    links: [
      link('STScI data use policy', 'https://archive.stsci.edu/publishing/data-use'),
      link(
        'CDS color survey record',
        'https://alasky.cds.unistra.fr/MocServer/query?ID=CDS%2FP%2FDSS2%2Fcolor&get=record&fmt=ascii',
      ),
    ],
    licenses: [CC_BY_NC_SA, ODBL],
    note: 'STScI allows scientific, educational and non-profit use under CC BY-NC-SA 4.0. CDS marks its color survey ODbL 1.0.',
    checked: DAY,
  },
  {
    id: 'panstarrs',
    group: 'pictures',
    name: 'Pan-STARRS DR1, colored by CDS',
    gives: 'Sharper broadband previews of small targets. Cropped.',
    credit: [
      'The Pan-STARRS1 Surveys (PS1) and the PS1 public science archive have been made possible through contributions by the Institute for Astronomy, the University of Hawaii, the Pan-STARRS Project Office, the Max-Planck Society and its participating institutes, the Max Planck Institute for Astronomy, Heidelberg and the Max Planck Institute for Extraterrestrial Physics, Garching, The Johns Hopkins University, Durham University, the University of Edinburgh, the Queen’s University Belfast, the Harvard-Smithsonian Center for Astrophysics, the Las Cumbres Observatory Global Telescope Network Incorporated, the National Central University of Taiwan, the Space Telescope Science Institute, the National Aeronautics and Space Administration under Grant No. NNX08AR22G issued through the Planetary Science Division of the NASA Science Mission Directorate, the National Science Foundation Grant No. AST–1238877, the University of Maryland, Eotvos Lorand University (ELTE), the Los Alamos National Laboratory, and the Gordon and Betty Moore Foundation.',
      'PanSTARRS DR1 color (i, r, g), PS1 Science Consortium, colored by T. Boch, CDS (CNRS/Université de Strasbourg). Images data retrieved from the Mikulski Archive for Space Telescopes (MAST) at STScI.',
    ],
    links: [
      link('Pan-STARRS at MAST', 'https://outerspace.stsci.edu/spaces/PANSTARRS/overview'),
      link(
        'CDS color survey record',
        'https://alasky.cds.unistra.fr/MocServer/query?ID=CDS%2FP%2FPanSTARRS%2FDR1%2Fcolor-i-r-g&get=record&fmt=ascii',
      ),
    ],
    licenses: [ODBL],
    checked: DAY,
  },
  {
    id: 'hips2fits',
    group: 'pictures',
    name: 'hips2fits',
    gives: 'The service that cut every preview out of its survey.',
    credit: ['This research made use of hips2fits, a service provided by CDS.'],
    links: [link('hips2fits', 'https://alasky.cds.unistra.fr/hips-image-services/hips2fits')],
    licenses: [CDS_TERMS],
    checked: DAY,
  },
  {
    id: 'openngc',
    group: 'targets',
    name: 'OpenNGC',
    gives: 'Most names, positions and sizes. Changed: targets were chosen, sizes corrected and others added.',
    credit: ['Adapted from OpenNGC by Mattia Verga, under CC BY-SA 4.0.'],
    links: [link('OpenNGC', 'https://github.com/mattiaverga/OpenNGC')],
    licenses: [CC_BY_SA],
    checked: DAY,
  },
  {
    id: 'simbad',
    group: 'targets',
    name: 'SIMBAD',
    gives: 'Positions of a few targets that OpenNGC lacks.',
    credit: [
      'This research has made use of the SIMBAD database, CDS, Strasbourg Astronomical Observatory, France.',
      '2000, A&AS, 143, 9, “The SIMBAD astronomical database”, Wenger et al.',
    ],
    links: [
      link('SIMBAD', 'https://simbad.cds.unistra.fr/simbad/'),
      link('How CDS asks to be acknowledged', 'https://cds.unistra.fr/help/acknowledgement/'),
    ],
    licenses: [CDS_TERMS],
    note: 'CDS’s pages for SIMBAD were unavailable that day. The credit line is from an Internet Archive copy of October 2, 2026.',
    checked: DAY,
  },
  {
    id: 'vizier',
    group: 'targets',
    name: 'VizieR',
    gives: 'The service the catalogs below were read through.',
    credit: [
      'This research has made use of the VizieR catalogue access tool, CDS, Strasbourg Astronomical Observatory, France (DOI: 10.26093/cds/vizier).',
      '2000, A&AS, 143, 23, “The VizieR database of astronomical catalogues”, Ochsenbein et al.',
    ],
    links: [link('VizieR', 'https://vizier.cfa.harvard.edu/viz-bin/VizieR')],
    licenses: [CDS_TERMS],
    checked: DAY,
  },
  catalog('sh2', 'VII/20', 'Catalogue of HII Regions', 'Sharpless S., Astrophys. J. Suppl. Ser. 4, 257 (1959)', 'Positions and sizes of nebulae.'),
  catalog('lbn', 'VII/9', 'Lynds’ Catalogue of Bright Nebulae', 'Lynds B.T., Astrophys. J. Suppl. Ser. 12, 163 (1965)', 'Positions and sizes of nebulae.'),
  catalog('vdb', 'VII/21', 'Catalogue of Reflection Nebulae', 'Van den Bergh S., Astron. J. 71, 990 (1966)', 'Positions and sizes of reflection nebulae.'),
  catalog(
    'rcw',
    'VII/216',
    'A catalogue of H-alpha emission regions in the Southern Milky Way',
    'Rodgers A.W., Campbell C.T., Whiteoak J.B., Mon. Not. R. Astron. Soc. 121, 103 (1960)',
    'Positions and sizes of southern nebulae.',
  ),
  catalog('ced', 'VII/231', 'Catalog of bright diffuse Galactic nebulae', 'Cederblad S., Lund Medd. Astron. Obs. Ser. II, 119, 1 (1946)', 'The size of the Western Veil.'),
  catalog(
    'pn',
    'V/84',
    'Strasbourg-ESO Catalogue of Galactic Planetary Nebulae',
    'Acker A., Ochsenbein F., Stenholm B., Tylenda R., Marcout J., Schohn C., European Southern Observatory (1992)',
    'Positions and sizes of planetary nebulae.',
  ),
  catalog(
    'ocl',
    'B/ocl',
    'New catalog of optically visible open clusters and candidates',
    'Dias W.S., Alessi B.S., Moitinho A., Lepine J.R.D., Astron. Astrophys. 389, 871 (2002)',
    'Sizes of open clusters.',
  ),
  catalog('snr', 'VII/297', 'A Catalogue of Galactic Supernova Remnants', 'Green D.A., Cavendish Laboratory, Cambridge (2025)', 'Positions and sizes of supernova remnants.'),
  {
    id: 'iau-star-names',
    group: 'stars',
    name: 'IAU Catalog of Star Names',
    gives: 'Names, positions and brightness of 21 bright stars. Changed: stars were chosen, and positions rounded.',
    credit: ['International Astronomical Union (IAU), Working Group on Star Names. IAU Catalog of Star Names, version of April 4, 2022.'],
    links: [link('The catalog', 'https://www.pas.rochester.edu/~emamajek/WGSN/IAU-CSN.txt')],
    licenses: [
      link('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'),
      link('The IAU’s terms', 'https://web.archive.org/web/20241217180424/https://www.iau.org/copyright/'),
    ],
    note: 'The catalog says it is under a Creative Commons Attribution license. The IAU’s page giving the version was unavailable that day, and was read in an Internet Archive copy of December 17, 2024.',
    checked: '2026-12-29',
  },
  {
    id: 'wmm',
    group: 'compass',
    name: 'World Magnetic Model, WMM2025',
    gives: 'The difference between a compass and true north, worked out on your device.',
    credit: [
      'NOAA NCEI Geomagnetic Modeling Team; British Geological Survey. 2024: World Magnetic Model 2025. NOAA National Centers for Environmental Information. https://doi.org/10.25921/aqfd-sd83. Accessed 2026-12-29.',
      'The model’s numbers are U.S. Government material, not subject to copyright protection.',
    ],
    links: [link('The model', 'https://www.ncei.noaa.gov/products/world-magnetic-model')],
    licenses: [link('Terms on its page', 'https://www.ncei.noaa.gov/products/world-magnetic-model')],
    note: 'Its page says the source code is in the public domain and not under copyright, and that the information and software may be used freely.',
    checked: '2026-12-29',
  },
  {
    id: 'open-meteo',
    group: 'forecast',
    name: 'Open-Meteo',
    gives: 'The cloud, haze and temperature forecast, for those who turn it on. Changed: cloud is averaged over the dark hours of each night, temperature is made into the largest drop in them, and haze is made into transparency.',
    credit: ['Weather data by Open-Meteo.com'],
    links: [link('Open-Meteo', 'https://open-meteo.com/')],
    licenses: [
      link('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'),
      link('Its terms in its README', 'https://github.com/open-meteo/open-meteo#terms--privacy'),
    ],
    note: 'Free for non-commercial use, up to 10,000 requests a day.',
    checked: '2026-12-28',
  },
  {
    id: 'cams',
    group: 'forecast',
    name: 'Copernicus Atmosphere Monitoring Service (CAMS)',
    gives: 'The haze in the forecast, through Open-Meteo. Changed: aerosol optical depth is made into transparency.',
    credit: [
      'Contains modified Copernicus Atmosphere Monitoring Service information 2026.',
      'METEO FRANCE, Institut national de l’environnement industriel et des risques (Ineris), Aarhus University, Norwegian Meteorological Institute (MET Norway), Jülich Institut für Energie- und Klimaforschung (IEK), Institute of Environmental Protection – National Research Institute (IEP-NRI), Koninklijk Nederlands Meteorologisch Instituut (KNMI), Nederlandse Organisatie voor toegepast-natuurwetenschappelijk onderzoek (TNO), Swedish Meteorological and Hydrological Institute (SMHI), Finnish Meteorological Institute (FMI), Italian National Agency for New Technologies, Energy and Sustainable Economic Development (ENEA) and Barcelona Supercomputing Center (BSC) (2022): CAMS European air quality forecasts, ENSEMBLE data. Copernicus Atmosphere Monitoring Service (CAMS) Atmosphere Data Store (ADS).',
    ],
    links: [
      link('Global forecasts', 'https://ads.atmosphere.copernicus.eu/datasets/cams-global-atmospheric-composition-forecasts'),
      link('European forecasts', 'https://ads.atmosphere.copernicus.eu/datasets/cams-europe-air-quality-forecasts'),
      link('Open-Meteo’s page on them', 'https://open-meteo.com/en/docs/air-quality-api'),
    ],
    licenses: [link('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/')],
    note: 'The second line is the one Open-Meteo’s page asks for. Neither the European Commission nor ECMWF, which runs the service, is responsible for any use made of this information.',
    checked: '2026-12-31',
  },
  {
    id: 'eccc-seeing',
    group: 'forecast',
    name: 'Environment and Climate Change Canada',
    gives: 'The seeing forecast, for those who agree to it. Changed: its values for the dark hours of a night are shown as a row, with their range in words.',
    credit: ['Data Source: Environment and Climate Change Canada'],
    links: [
      link('MSC Open Data', 'https://eccc-msc.github.io/open-data/en/'),
      link('About the seeing forecast', 'https://www.canada.ca/en/environment-climate-change/services/weather-general-tools-resources/astronomy/seeing-forecast.html'),
    ],
    licenses: [link('Data Services End-use Licence', 'https://eccc-msc.github.io/open-data/en/licence/')],
    note: 'It is provided as is, with no warranty.',
    checked: '2026-12-31',
  },
  {
    id: 'astronomy-engine',
    group: 'software',
    name: 'Astronomy Engine',
    gives: 'Where the sun, moon and targets are.',
    credit: ['Astronomy Engine by Don Cross, under the MIT license.'],
    links: [link('Astronomy Engine', 'https://github.com/cosinekitty/astronomy')],
    licenses: [link('MIT license', 'https://github.com/cosinekitty/astronomy/blob/master/LICENSE')],
    package: 'astronomy-engine',
    notice: mit('Copyright (c) 2019-2023 Don Cross <cosinekitty@gmail.com>'),
    checked: DAY,
  },
  {
    id: 'vite',
    group: 'software',
    name: 'Vite',
    gives: 'The build tool. It puts a small loading helper of its own into the app.',
    credit: ['Vite, by VoidZero Inc. and Vite contributors, under the MIT license.'],
    links: [link('Vite', 'https://github.com/vitejs/vite')],
    licenses: [link('MIT license', 'https://github.com/vitejs/vite/blob/main/LICENSE')],
    package: 'vite',
    notice: mit('Copyright (c) 2019-present, VoidZero Inc. and Vite contributors'),
    checked: DAY,
  },
  {
    id: 'svelte',
    group: 'software',
    name: 'Svelte',
    gives: 'The screens.',
    credit: ['Svelte, by the Svelte Contributors, under the MIT license.'],
    links: [link('Svelte', 'https://github.com/sveltejs/svelte')],
    licenses: [link('MIT license', 'https://github.com/sveltejs/svelte/blob/main/LICENSE.md')],
    package: 'svelte',
    notice: mit('Copyright (c) 2016-2026 Svelte Contributors'),
    checked: DAY,
  },
  {
    id: 'sentry',
    group: 'software',
    name: 'Sentry JavaScript SDK',
    gives: 'Sends unexpected errors to the app’s maker, from the published app only.',
    credit: ['Sentry JavaScript SDK, by Functional Software, Inc. dba Sentry, under the MIT license.'],
    links: [link('Sentry JavaScript SDK', 'https://github.com/getsentry/sentry-javascript')],
    licenses: [link('MIT license', 'https://github.com/getsentry/sentry-javascript/blob/develop/LICENSE')],
    package: '@sentry/browser',
    parts: ['@sentry/core', '@sentry/browser-utils', '@sentry/conventions'],
    notice: mit(
      'Copyright (c) 2019 Functional Software, Inc. dba Sentry\n' +
        'Copyright (c) 2020 Functional Software, Inc. dba Sentry\n' +
        'Copyright (c) 2023-2025 Functional Software, Inc. dba Sentry',
    ),
    checked: '2027-01-01',
  },
]

/**
 * @param {string[]} ids  sources something names
 * @returns {string[]} those with no credit
 */
export function uncredited(ids) {
  return ids.filter((id) => !CREDITS.some((credit) => credit.id === id))
}
