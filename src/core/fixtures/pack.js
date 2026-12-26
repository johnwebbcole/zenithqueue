/** A made-up preview pack in the shape tools/previews writes, for specs. No survey images. */
const broad = {
  kind: 'broadband',
  source: 'broad',
  credit: 'Pictures by nobody.',
  license: 'ODbL 1.0',
  width: 60,
  height: 40,
}

export const examplePack = {
  version: 1,
  sources: {
    narrow: {
      name: 'Made-up narrowband survey',
      url: 'https://example.com/narrow',
      licenseUrl: 'https://example.com/by-nc-sa',
    },
    broad: { name: 'Made-up broadband survey', url: 'https://example.com/broad', licenseUrl: 'https://example.com/odbl' },
  },
  images: {
    'images/neb-hoo.webp': {
      kind: 'narrowband',
      source: 'narrow',
      credit: 'Maps by nobody.',
      license: 'CC BY-NC-SA 4.0',
      width: 60,
      height: 40,
      bytes: 3000,
    },
    'images/neb-broad.webp': { ...broad, bytes: 5000 },
    'images/south-broad.webp': { ...broad, bytes: 4000 },
  },
  targets: {
    neb: {
      previews: { 'f4:l-extreme': 'images/neb-hoo.webp', 'f4:l-pro': 'images/neb-broad.webp' },
      signal: { ha: 0.8, oiii: 0.2 },
    },
    south: {
      previews: { 'f4:l-extreme': 'images/south-broad.webp' },
      fallback: 'The narrowband survey stops at -16° declination.',
    },
  },
}
