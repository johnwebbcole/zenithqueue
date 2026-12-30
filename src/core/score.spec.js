import { describe, expect, test } from 'vitest'
import { FILTERS, RIGS } from '../data/gear.js'
import { TARGETS } from '../data/targets.js'
import { frameArcmin, pixelScale } from './gear.js'
import { MARKS, SII_MARGIN, WEIGHTS, bestFilter, isTooSmall, scoreTarget } from './score.js'

/**
 * @template T
 * @param {T | null | undefined} value
 * @returns {T}
 */
const must = (value) => {
  if (value == null) throw new Error('expected a value')
  return value
}
const f10 = must(RIGS[0])
const f4 = must(RIGS[1])
const filterNamed = (/** @type {string} */ id) => must(FILTERS.find((f) => f.id === id))
const extreme = filterNamed('l-extreme')
const targetNamed = (/** @type {string} */ id) => must(TARGETS.find((t) => t.id === id))

/** @type {import('./target.js').Target} */
const nebula = {
  id: 'n',
  names: ['n'],
  type: 'emission',
  ra: 0,
  dec: 0,
  sizeArcmin: [10, 5],
  sizeSource: 'published',
}
const lasting = (/** @type {number} */ minutes, averageAlt = 60) => ({ minutes, averageAlt })
const score = (
  /** @type {Partial<import('./target.js').Target>} */ target = {},
  windows = [lasting(240)],
  rig = f10,
  filter = extreme,
  /** @type {import('./score.js').Progress | undefined} */ progress = undefined,
) => scoreTarget({ ...nebula, ...target }, windows, rig, filter, progress)

test('the weights are the design’s, and add up to 100', () => {
  expect(WEIGHTS).toEqual({ clearTime: 30, frameFit: 25, signal: 25, altitude: 10, project: 10 })
  expect(Object.values(WEIGHTS).reduce((a, b) => a + b)).toBe(100)
})

test('a perfect target scores 100, and the total is the sum of the parts', () => {
  expect(score({ signal: { ha: 1, oiii: 1 } }).total).toBe(100)
  const { total, parts } = score({ sizeArcmin: [3, 2] }, [lasting(100, 41)])
  expect(total).toBeCloseTo(Object.values(parts).reduce((a, b) => a + b), 9)
})

describe('clear time', () => {
  test.each([
    [0, 0],
    [120, 15],
    [240, 30],
    [600, 30],
  ])('%s minutes earns %s', (minutes, points) => {
    expect(score({}, [lasting(minutes)]).parts.clearTime).toBeCloseTo(points, 9)
  })
  test('adds the windows of one night together', () => {
    expect(score({}, [lasting(90), lasting(90)]).parts.clearTime).toBeCloseTo(22.5, 9)
  })
})

describe('frame fit', () => {
  const short = Math.min(...frameArcmin(f10))
  const fit = (/** @type {number} */ arcmin, rig = f10) => score({ sizeArcmin: [arcmin, arcmin] }, undefined, rig).parts.frameFit

  const long = Math.max(...frameArcmin(f10))

  test('is full from 25% of the short side to 80% of the long side (D-43)', () => {
    for (const arcmin of [0.25 * short, short, long * 0.799, long * 0.8]) expect(fit(arcmin)).toBeCloseTo(25, 9)
  })
  test('falls in a straight line above that, to nothing at twice the long side', () => {
    expect(fit(0.801 * long)).toBeCloseTo((25 * (2 - 0.801)) / 1.2, 9)
    expect(fit(1.4 * long)).toBeCloseTo(12.5, 9)
    expect(fit(1.999 * long)).toBeCloseTo((25 * 0.001) / 1.2, 9)
    expect(fit(2 * long)).toBeCloseTo(0, 9)
    expect(fit(2.001 * long)).toBe(0)
    expect(fit(20 * long)).toBe(0)
  })
  test('a square sensor has the same upper limits against either side', () => {
    const square = { ...f10, sensor: { ...f10.sensor, wPx: f10.sensor.hPx } }
    const side = Math.min(...frameArcmin(square))
    expect(fit(0.8 * side, square)).toBeCloseTo(25, 9)
    expect(fit(1.4 * side, square)).toBeCloseTo(12.5, 9)
    expect(fit(2 * side, square)).toBeCloseTo(0, 9)
  })
  test('a sensor held on end counts its longer side', () => {
    const { wPx, hPx } = f10.sensor
    const onEnd = { ...f10, sensor: { ...f10.sensor, wPx: hPx, hPx: wPx } }
    expect(frameArcmin(onEnd)).toEqual(frameArcmin(f10).reverse())
    expect(fit(1.4 * long, onEnd)).toBeCloseTo(12.5, 9)
  })
  test('only the target’s long side counts, whichever way it is turned', () => {
    const turned = (/** @type {number} */ angleDeg) =>
      score({ sizeArcmin: [1.4 * long, short / 2], angleDeg }).parts.frameFit
    for (const angle of [0, 90, 137]) expect(turned(angle)).toBeCloseTo(12.5, 9)
  })
  test('a target larger than the frame still scores', () => {
    const { total, parts } = score({ sizeArcmin: [long * 1.6, long * 1.6] })
    expect(parts.frameFit).toBeGreaterThan(0)
    expect(total).toBeGreaterThan(0)
  })
  test('M97 at f/10 keeps most of its points, though it fills about 14% of the frame', () => {
    const m97 = targetNamed('m97')
    expect(m97.sizeArcmin[0] / short).toBeLessThan(0.15)
    expect(score(m97).parts.frameFit).toBeGreaterThan(0.8 * 25)
  })
  test('small targets lose points quickly once they span under 250 pixels', () => {
    const at250 = (250 * pixelScale(f10)) / 60
    expect(fit(at250)).toBeCloseTo(25 * MARKS.frameFit.smallShare, 9)
    expect(fit(at250 / 2)).toBeCloseTo((25 * MARKS.frameFit.smallShare) / 2, 9)
  })

  describe('on a scope of 1 arcsecond per pixel or coarser', () => {
    const wideShort = Math.min(...frameArcmin(f4))
    test('falls in a straight line below 25% of the frame, to nothing (D-42)', () => {
      expect(fit(0.25 * wideShort, f4)).toBeCloseTo(25, 9)
      expect(fit(0.125 * wideShort, f4)).toBeCloseTo(12.5, 9)
      expect(fit(0.025 * wideShort, f4)).toBeCloseTo(2.5, 9)
    })
    test('spanning 250 pixels earns nothing extra', () => {
      expect((9 * 60) / pixelScale(f4)).toBeGreaterThan(MARKS.frameFit.smallPixels)
      expect(fit(9, f4)).toBeCloseTo((25 * 9) / wideShort / 0.25, 9)
      expect(fit(9, f4)).toBeLessThan(8)
    })
    test('M97 and M76 score well at f/10 and badly at f/4', () => {
      for (const id of ['m97', 'm76']) {
        expect(score(targetNamed(id)).parts.frameFit).toBeGreaterThan(0.8 * 25)
        expect(score(targetNamed(id), undefined, f4).parts.frameFit).toBeLessThan(0.2 * 25)
      }
    })
    test('exactly 1 arcsecond per pixel counts as coarse, and just under it as fine', () => {
      const focalMm = (f4.sensor.pixelUm * 206.265) / 1
      const at = (/** @type {number} */ mm) => ({ ...f4, focalMm: mm })
      expect(pixelScale(at(focalMm))).toBe(1)
      const arcmin = 300 / 60
      expect(fit(arcmin, at(focalMm))).toBeLessThan(0.5 * 25)
      expect(fit(arcmin, at(focalMm * 1.001))).toBeGreaterThan(0.8 * 25)
    })
    test('a mosaic scores as it does on a fine scope that it overfills as much', () => {
      const wideLong = Math.max(...frameArcmin(f4))
      expect(fit(1.6 * wideLong, f4)).toBeCloseTo(fit(1.6 * long), 9)
      expect(fit(1.6 * wideLong, f4)).toBeCloseTo((25 * 0.4) / 1.2, 9)
    })
  })
})

describe('filter signal', () => {
  const signal = (/** @type {import('./target.js').Target['signal']} */ s, filter = extreme) => {
    const { parts, rated } = score({ signal: s }, undefined, undefined, filter)
    return [parts.signal, rated]
  }
  test('is full when both lines are bright, half for one, and nothing for neither', () => {
    expect(signal({ ha: 1, oiii: 1 })).toEqual([25, true])
    expect(signal({ ha: 1, oiii: 0 })).toEqual([12.5, true])
    expect(signal({ ha: 0, oiii: 0 })).toEqual([0, true])
  })
  test('with no data earns 12.5 points and is not rated', () => {
    expect(signal(undefined)).toEqual([12.5, false])
    expect(signal({})).toEqual([12.5, false])
    expect(signal({ ha: 1 })).toEqual([12.5, false])
  })
  test('is not rated through a broadband filter', () => {
    expect(signal({ ha: 1, oiii: 1, sii: 1 }, filterNamed('l-pro'))).toEqual([12.5, false])
  })
})

test.each([
  [20, 0],
  [30, 0],
  [45, 5],
  [60, 10],
  [80, 10],
])('an average altitude of %s° earns %s', (alt, points) => {
  expect(score({}, [lasting(240, alt)]).parts.altitude).toBeCloseTo(points, 9)
})

test('the average altitude counts a long window for more than a short one', () => {
  expect(score({}, [lasting(180, 60), lasting(90, 30)]).parts.altitude).toBeCloseTo(20 / 3, 9)
})

test('a night with no windows earns nothing for time or altitude', () => {
  expect(score({}, []).parts).toMatchObject({ clearTime: 0, altitude: 0 })
})

test.each([
  ['nothing recorded', undefined, 10],
  ['hours but no goal', { hours: 12 }, 10],
  ['half way to the goal', { hours: 5, goalHours: 10 }, 10],
  ['at the goal', { hours: 10, goalHours: 10 }, 0],
])('project, %s', (_name, progress, points) => {
  expect(score({}, undefined, undefined, undefined, progress).parts.project).toBe(points)
})

describe('bestFilter', () => {
  const best = (/** @type {Partial<import('./target.js').Target>} */ target, filters = FILTERS) =>
    bestFilter({ ...nebula, ...target }, filters)?.id

  test.each(/** @type {const} */ (['galaxy', 'cluster', 'reflection']))('%s gets broadband', (type) => {
    expect(best({ type })).toBe('l-pro')
  })
  test.each(/** @type {const} */ (['emission', 'planetary', 'snr']))('%s gets dual-band', (type) => {
    expect(best({ type })).toBe('l-extreme')
  })
  test('takes the brightest pair of lines', () => {
    expect(best({ signal: { ha: 0.2, oiii: 0.9, sii: 0.8 } })).toBe('askar-d2')
    expect(best({ signal: { ha: 0.9, oiii: 0.2, sii: 0.1 } })).toBe('l-extreme')
  })
  test('counts Hb as fainter than the Ha it is estimated from', () => {
    expect(best({ signal: { ha: 1, oiii: 0.4, sii: 0.5 } })).toBe('l-extreme')
  })
  test('prefers a faint rated filter to one nothing is known about', () => {
    expect(best({ signal: { ha: 0.2, oiii: 0.1 } })).toBe('l-extreme')
  })
  test('never picks a filter that blocks all light', () => {
    const dark = FILTERS.filter((f) => !f.passes.length)
    expect(dark).toHaveLength(1)
    expect(best({}, dark)).toBeUndefined()
    expect(best({ type: 'galaxy' }, dark)).toBeUndefined()
  })
  test('a wheel without the right kind: nebulae can use broadband, galaxies cannot use dual-band', () => {
    expect(best({}, [filterNamed('dark'), filterNamed('l-pro')])).toBe('l-pro')
    expect(best({ type: 'galaxy' }, [extreme])).toBeUndefined()
  })

  describe('between Ha/OIII and SII (D-44)', () => {
    // L-eXtreme takes (Ha + OIII) / 2 and Askar D2 (SII + OIII) / 2, so D2 leads by half of SII - Ha.
    const led = (/** @type {number} */ sii, filters = FILTERS) => best({ signal: { ha: 0.2, oiii: 0.2, sii } }, filters)
    const d2 = filterNamed('askar-d2')
    const antlia = filterNamed('antlia-hb-sii')

    test('the margin starts at 0.05', () => {
      expect(SII_MARGIN).toBe(0.05)
    })
    test.each([
      ['no lead', 0.2, 'l-extreme'],
      ['a lead just under the margin', 0.299, 'l-extreme'],
      ['a lead of exactly the margin', 0.3, 'askar-d2'],
      ['a lead over the margin', 0.34, 'askar-d2'],
    ])('%s', (_name, sii, id) => {
      expect(led(sii)).toBe(id)
    })
    test('a lead of exactly the margin counts, though floating point puts it a hair under', () => {
      expect((0.3 + 0.2) / 2 - (0.2 + 0.2) / 2).toBeLessThan(0.05)
      expect(led(0.3)).toBe('askar-d2')
    })
    test('the order of the wheel makes no difference', () => {
      const reversed = [...FILTERS].reverse()
      expect(led(0.299, reversed)).toBe('l-extreme')
      expect(led(0.3, reversed)).toBe('askar-d2')
      expect(led(0.2, [d2, extreme])).toBe('l-extreme')
    })
    test('goes by the light a filter passes, not its name or id', () => {
      const renamed = [
        { id: 'one', name: 'L-eXtreme', passes: d2.passes },
        { id: 'two', name: 'Askar D2 SII', passes: extreme.passes },
      ]
      expect(led(0.299, renamed)).toBe('two')
      expect(led(0.3, renamed)).toBe('one')
    })
    test('a filter for SII alone needs the margin too', () => {
      const sii = { id: 'sii', name: 'SII', passes: /** @type {const} */ (['sii']) }
      const wheel = [{ ...sii, passes: [...sii.passes] }, extreme]
      expect(led(0.24, wheel)).toBe('l-extreme')
      expect(led(0.25, wheel)).toBe('sii')
    })
    test('two SII filters are compared without a margin', () => {
      // Antlia (SII, Hb) leads D2 by under the margin here.
      const signal = { ha: 1, oiii: 0.34, sii: 0.9 }
      expect(best({ signal }, [d2, antlia])).toBe('antlia-hb-sii')
      expect(best({ signal }, [antlia, d2])).toBe('antlia-hb-sii')
    })
    test('a wheel of only one kind picks its brightest', () => {
      const oiii = { id: 'oiii', name: 'OIII', passes: [.../** @type {const} */ (['oiii'])] }
      const signal = { ha: 0.2, oiii: 0.22, sii: 0.21 }
      expect(best({ signal }, [extreme, oiii])).toBe('oiii')
      expect(best({ signal }, [antlia, d2])).toBe('askar-d2')
    })
    test('with no known brightness, the first in the wheel stays', () => {
      expect(best({}, [d2, extreme])).toBe('askar-d2')
      expect(best({ signal: {} }, [antlia, extreme])).toBe('antlia-hb-sii')
    })
    test('an SII filter is kept when nothing is known about the Ha/OIII one', () => {
      expect(best({ signal: { oiii: 0, sii: 0 } })).toBe('askar-d2')
    })
  })
})

describe('too small for the automatic plan (D-47)', () => {
  const sized = (/** @type {number} */ long, short = long) => ({
    ...nebula,
    sizeArcmin: /** @type {[number, number]} */ ([long, short]),
  })
  /** 206,265 arcseconds to a radian make this exactly 1 arcsecond per pixel, and the frame 150′ × 100′. */
  const coarse = { ...f4, focalMm: 825.06, sensor: { name: 'made up', wPx: 9000, hPx: 6000, pixelUm: 4 } }

  test('on the f/4, M97 is, and Jones-Emberson 1 and Abell 31 aren’t', () => {
    expect(isTooSmall(targetNamed('m97'), f4)).toBe(true)
    expect(isTooSmall(targetNamed('jner1'), f4)).toBe(false)
    expect(isTooSmall(targetNamed('abell31'), f4)).toBe(false)
  })
  test('the cutoff is 5% of the short side, and exactly that stays in', () => {
    expect(isTooSmall(sized(4.99), coarse)).toBe(true)
    expect(isTooSmall(sized(5), coarse)).toBe(false)
    const limit = 0.05 * Math.min(...frameArcmin(f4))
    expect(limit).toBeCloseTo(6.25, 1)
    expect(isTooSmall(sized(limit), f4)).toBe(false)
  })
  test('the long side decides', () => {
    expect(isTooSmall(sized(7, 1), f4)).toBe(false)
    expect(isTooSmall(sized(6, 6), f4)).toBe(true)
  })
  test('nothing is with pixels finer than 1 arcsecond, and exactly 1 is coarse', () => {
    expect(TARGETS.filter((target) => isTooSmall(target, f10))).toEqual([])
    expect(isTooSmall(sized(0.1), f10)).toBe(false)
    expect(pixelScale(coarse)).toBe(1)
    expect(isTooSmall(sized(1), coarse)).toBe(true)
    expect(isTooSmall(sized(1), { ...coarse, focalMm: 826 })).toBe(false)
  })
})
