import { describe, expect, test } from 'vitest'
import { below, drawFrame, flat, gaussian, leaves, randomFrom } from './fixtures/madeUpFrames.js'
import { treeAltitude } from './horizon.js'
import { findSkyline } from './skyline.js'
import {
  FOCAL_MAX_SPREAD,
  FOCAL_TRIPOD_RANGE,
  MAX_SAMPLES,
  addSamples,
  fitFocal,
  fitFocalAcross,
  frameMatrix,
  closeFound,
  cutSamples,
  nothingFound,
  pixelAim,
  pixelOf,
  skylineSamples,
  sweepLine,
  sweepToPoints,
  unjoinedGaps,
  unmarkedLine,
} from './sweep.js'
import { cameraDirection, cameraRoll, rotationMatrix, turnBetween } from './trace.js'

/** @typedef {import('./trace.js').Matrix} Matrix */

const RAD = Math.PI / 180
const [WIDTH, HEIGHT] = [120, 160]
/** For a frame that sees 60° from top to bottom. */
const FOCAL = HEIGHT / 2 / Math.tan(30 * RAD)

/**
 * A phone held to look at a heading and height, turned clockwise about the camera by `roll`.
 * @returns {Matrix}
 */
function held(/** @type {number} */ heading, /** @type {number} */ height, roll = 0) {
  const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = rotationMatrix(-heading, 90 + height, 0)
  // The phone's top leans toward its right side, and its right side toward its bottom.
  const [c, s] = [Math.cos(roll * RAD), Math.sin(roll * RAD)]
  return [
    m0 * c - m1 * s, m1 * c + m0 * s, m2,
    m3 * c - m4 * s, m4 * c + m3 * s, m5,
    m6 * c - m7 * s, m7 * c + m6 * s, m8,
  ]
}

function nearAngle(/** @type {number | null | undefined} */ actual, /** @type {number} */ expected, within = 1e-6) {
  expect(actual).toEqual(expect.any(Number))
  expect(Math.abs(turnBetween(Number(actual), expected)), `${actual} is not near ${expected}`).toBeLessThan(within)
}

describe('pixelAim', () => {
  test.each([0, 90, 359].flatMap((heading) => [0, 40].map((height) => ({ heading, height }))))(
    'the middle pixel looks where the camera does: $heading°, $height° high',
    ({ heading, height }) => {
      const matrix = held(heading, height)
      const aim = pixelAim(matrix, FOCAL, WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT)
      nearAngle(aim.heading, heading)
      expect(aim.height).toBeCloseTo(height, 6)
      nearAngle(aim.heading, cameraDirection(matrix).heading ?? NaN)
    },
  )

  test('the top is up and the right is clockwise, by the angles the field of view gives', () => {
    const top = pixelAim(held(90, 0), FOCAL, WIDTH / 2, 0, WIDTH, HEIGHT)
    expect(top.height).toBeCloseTo(30, 6)
    nearAngle(top.heading, 90)
    const right = pixelAim(held(90, 0), FOCAL, WIDTH, HEIGHT / 2, WIDTH, HEIGHT)
    nearAngle(right.heading, 90 + Math.atan(WIDTH / 2 / FOCAL) / RAD)
    expect(right.height).toBeCloseTo(0, 6)
  })

  test('a rolled phone gives the same direction for the same place', () => {
    const matrix = held(200, 15, 10)
    expect(cameraRoll(matrix)).toBeCloseTo(10, 6)
    const { x, y } = pixelOf(matrix, FOCAL, { az: 207, alt: 26 }, WIDTH, HEIGHT) ?? { x: 0, y: 0 }
    // To the right of the middle and above it, by hand: 7° and 11° away, less the roll.
    expect(x).toBeGreaterThan(WIDTH / 2)
    expect(y).toBeLessThan(HEIGHT / 2 - FOCAL * Math.tan(8 * RAD))
    const aim = pixelAim(matrix, FOCAL, x, y, WIDTH, HEIGHT)
    nearAngle(aim.heading, 207, 0.01)
    expect(aim.height).toBeCloseTo(26, 2)
  })

  test('straight up has no heading', () => {
    expect(pixelAim(held(90, 60), FOCAL, WIDTH / 2, 0, WIDTH, HEIGHT).heading).toBeNull()
  })
})

describe('pixelOf', () => {
  test('puts a direction where the angles say, and gives back what pixelAim read', () => {
    expect(pixelOf(held(90, 0), FOCAL, { az: 90, alt: 30 }, WIDTH, HEIGHT)).toEqual({ x: expect.closeTo(WIDTH / 2, 6), y: expect.closeTo(0, 6) })
    expect(pixelOf(held(350, 0), FOCAL, { az: 10, alt: 0 }, WIDTH, HEIGHT)?.x).toBeCloseTo(WIDTH / 2 + FOCAL * Math.tan(20 * RAD), 6)
    const matrix = held(355, 20, 7)
    const { heading: az, height: alt } = pixelAim(matrix, FOCAL, 100, 30, WIDTH, HEIGHT)
    expect(pixelOf(matrix, FOCAL, { az: az ?? 0, alt }, WIDTH, HEIGHT)).toEqual({ x: expect.closeTo(100, 6), y: expect.closeTo(30, 6) })
  })
  test('nothing behind the camera is in the picture', () => {
    expect(pixelOf(held(90, 0), FOCAL, { az: 270, alt: 0 }, WIDTH, HEIGHT)).toBeNull()
  })
})

describe('frameMatrix', () => {
  test('changes nothing in portrait', () => {
    expect(frameMatrix(held(30, 20), 0)).toEqual(held(30, 20))
  })

  // From the W3C text: at 90 the screen is turned a quarter counterclockwise, so the phone's top is
  // to the left and its right side is up.
  test.each([
    { angle: 90, roll: -90 },
    { angle: 270, roll: 90 },
  ])('in landscape at $angle, the top of the frame is up and its right side is clockwise', ({ angle, roll }) => {
    const phone = held(120, 0, roll)
    expect(cameraRoll(phone)).toBeCloseTo(roll, 6)
    const frame = frameMatrix(phone, angle)
    expect(cameraRoll(frame)).toBeCloseTo(0, 6)
    const [width, height] = [160, 120]
    const top = pixelAim(frame, FOCAL, width / 2, 0, width, height)
    nearAngle(top.heading, 120)
    expect(top.height).toBeCloseTo(Math.atan(height / 2 / FOCAL) / RAD, 6)
    nearAngle(pixelAim(frame, FOCAL, width, height / 2, width, height).heading, 120 + Math.atan(width / 2 / FOCAL) / RAD)
  })
})

describe('fitFocal', () => {
  /** A tilt of `range` degrees past a skyline 25° high, `off` rows out at random. */
  function tilt(/** @type {number} */ range, off = 0, seed = 1) {
    const random = randomFrom(seed)
    return Array.from({ length: 40 }, (_, i) => {
      const height = 25 - range / 2 + (range * i) / 39
      return { height, row: HEIGHT / 2 - FOCAL * Math.tan((25 - height) * RAD) + off * gaussian(random) }
    })
  }

  test('finds the field of view from a 12° tilt', () => {
    const fit = fitFocal(tilt(12), HEIGHT)
    expect(Math.abs((fit?.focal ?? 0) / FOCAL - 1)).toBeLessThan(0.01)
    expect(fit?.spread).toBeLessThan(0.05)
    expect(fit?.range).toBeCloseTo(12, 6)
  })

  test.each([1, 2, 3, 4, 5])('is within 3%% with the skyline a row out at random (seed %i)', (seed) => {
    const fit = fitFocal(tilt(12, 1, seed), HEIGHT)
    expect(Math.abs((fit?.focal ?? 0) / FOCAL - 1)).toBeLessThan(0.03)
    expect(fit?.spread).toBeLessThan(FOCAL_MAX_SPREAD)
  })

  test('says so when the phone was hardly tilted', () => {
    const range = fitFocal(tilt(3), HEIGHT)?.range
    expect(range).toBeCloseTo(3, 6)
    expect(range).toBeLessThan(FOCAL_TRIPOD_RANGE)
  })

  test('leaves out rows that are only the edge of the frame', () => {
    const edges = [{ height: 70, row: HEIGHT }, { height: -20, row: 0 }]
    expect(fitFocal([...tilt(12), ...edges], HEIGHT)).toEqual(fitFocal(tilt(12), HEIGHT))
  })

  test('a skyline that stays put while the phone tilts fits no field of view', () => {
    const stuck = tilt(20).map(({ height }) => ({ height, row: 60 }))
    expect(fitFocal(stuck, HEIGHT)?.spread).toBeGreaterThan(FOCAL_MAX_SPREAD)
  })

  test('has nothing to say about too few samples', () => {
    expect(fitFocal([], HEIGHT)).toBeNull()
    expect(fitFocal(tilt(12).slice(0, 2), HEIGHT)).toBeNull()
  })
})

// The first two real traces measured the same phone as 107 and 127 (#209).
describe('fitFocalAcross', () => {
  const frame = { width: WIDTH, height: HEIGHT }
  const roof = (/** @type {number} */ az) => 15 + 0.3 * turnBetween(az, 90)
  const level = () => 15
  /** What the camera sees of a yard, held each way in turn. */
  const pictures = (/** @type {(az: number) => number} */ yard, /** @type {[heading: number, tilt: number][]} */ ways, focal = FOCAL) =>
    ways.map(([heading, tilt]) => {
      const matrix = held(heading, tilt)
      const rows = Array.from({ length: WIDTH }, (_, x) => {
        let [low, high] = [0, HEIGHT]
        while (high - low > 0.01) {
          const y = (low + high) / 2
          const aim = pixelAim(matrix, focal, x + 0.5, y, WIDTH, HEIGHT)
          if (aim.height < yard(aim.heading ?? 0)) high = y
          else low = y
        }
        return high < 0.02 ? 0 : low > HEIGHT - 0.02 ? HEIGHT : high
      })
      return { matrix, rows }
    })
  /** Tilting by 12° while turning by `turn`. */
  const ways = (/** @type {number} */ turn, tilt = 12) =>
    Array.from({ length: 40 }, (_, i) => /** @type {[number, number]} */ ([90 + (turn * i) / 39, 9 + (tilt * i) / 39]))
  const off = (/** @type {{ focal: number } | null} */ fit, focal = FOCAL) => Math.abs((fit?.focal ?? 0) / focal - 1)

  test.each([-8, 0, 8])('is right under a sloping roof while the phone turns by %d°', (turn) => {
    for (const focal of [FOCAL, 115]) {
      const fit = fitFocalAcross(pictures(roof, ways(turn), focal), frame)
      expect(off(fit, focal)).toBeLessThan(0.02)
      expect(fit?.rise).toBeGreaterThan(1)
    }
  })

  test('where the middle column alone is far out', () => {
    const middle = pictures(roof, ways(8)).map(({ rows }, i) => ({ height: ways(8)[i]?.[1] ?? 0, row: rows[WIDTH / 2] ?? 0 }))
    expect(off(fitFocal(middle, HEIGHT))).toBeGreaterThan(0.1)
  })

  test('is right under a level skyline', () => {
    expect(off(fitFocalAcross(pictures(level, ways(0)), frame))).toBeLessThan(0.02)
  })

  test('one column in five far too low doesn’t change it', () => {
    const random = randomFrom(3)
    const wrong = pictures(roof, ways(8)).map(({ matrix, rows }) => ({
      matrix,
      rows: rows.map((row) => (random() < 0.2 ? Math.min(HEIGHT - 1, row + 10 + 20 * random()) : row)),
    }))
    expect(off(fitFocalAcross(wrong, frame))).toBeLessThan(0.02)
  })

  test('a turn with no tilt is enough, under trees that are not level', () => {
    const trees = (/** @type {number} */ az) => 15 + 5 * Math.sin(az * 6 * RAD)
    const fit = fitFocalAcross(pictures(trees, ways(50, 0)), frame)
    expect(off(fit)).toBeLessThan(0.02)
    expect(fit?.rise).toBeGreaterThan(1)
  })

  test.each([1, 2, 3])('ragged treetops, never twice the same, don’t make a long lens fit better (seed %i)', (seed) => {
    const random = randomFrom(seed)
    const trees = (/** @type {number} */ az) => 18 + 5 * Math.sin(az * 6 * RAD)
    // Nobody turns quite level.
    const wander = Array.from({ length: 30 }, (_, i) => /** @type {[number, number]} */ ([i * 1.6, 18 + 5 * Math.sin(i / 8)]))
    const seen = pictures(trees, wander).map(({ matrix, rows }) => ({ matrix, rows: rows.map((row) => row + 8 * (random() - 0.5)) }))
    expect(off(fitFocalAcross(seen, frame))).toBeLessThan(0.1)
  })

  test('says that any would do for a phone held still', () => {
    expect(fitFocalAcross(pictures(roof, ways(0, 0)), frame)?.rise ?? 0).toBeLessThan(0.1)
  })

  test('says so too for a turn along a level skyline held in the middle', () => {
    const middle = Array.from({ length: 40 }, (_, i) => /** @type {[number, number]} */ ([90 + i, 15]))
    expect(fitFocalAcross(pictures(level, middle), frame)?.rise ?? 0).toBeLessThan(0.2)
  })

  test('has nothing to say about too little', () => {
    expect(fitFocalAcross([], frame)).toBeNull()
    expect(fitFocalAcross(pictures(level, ways(0)).slice(0, 2), frame)).toBeNull()
    expect(fitFocalAcross(ways(0).map(([h, t]) => ({ matrix: held(h, t), rows: new Array(WIDTH).fill(null) })), frame)).toBeNull()
  })
})

describe('skylineSamples', () => {
  const frame = { width: WIDTH, height: HEIGHT }

  test('keeps to the middle, and to rows inside the picture', () => {
    const matrix = held(45, 10)
    const all = skylineSamples(new Array(WIDTH).fill(HEIGHT / 2), matrix, FOCAL, frame)
    expect(all.length).toBe(24)
    for (const { az, alt } of all) {
      expect(Math.abs(turnBetween(az, 45))).toBeLessThan(5.2)
      expect(alt).toBeCloseTo(10, 0)
    }
    const wide = skylineSamples(new Array(WIDTH).fill(HEIGHT / 2), matrix, FOCAL, frame, { halfWidthDeg: 10 })
    expect(wide.length).toBeGreaterThan(all.length)
    for (const row of [null, 0, HEIGHT]) expect(skylineSamples(new Array(WIDTH).fill(row), matrix, FOCAL, frame)).toEqual([])
  })
})

test('cutSamples says which side of the picture the skyline left by, near the middle only', () => {
  const frame = { width: WIDTH, height: HEIGHT }
  const cut = (/** @type {number | null} */ row) => cutSamples(new Array(WIDTH).fill(row), held(80, 20), FOCAL, frame)
  expect(cut(HEIGHT / 2)).toEqual([])
  expect(cut(null)).toEqual([])
  expect(new Set(cut(0).map(({ alt }) => alt))).toEqual(new Set([90]))
  expect(new Set(cut(HEIGHT).map(({ alt }) => alt))).toEqual(new Set([0]))
  for (const { az } of [...cut(0), ...cut(HEIGHT)]) expect(Math.abs(az - 80)).toBeLessThan(9)
})

describe('sweepToPoints', () => {
  const at = (/** @type {number} */ az, /** @type {number[]} */ ...alts) => alts.map((alt) => ({ az, alt }))

  test('one wild sample changes nothing', () => {
    expect(sweepToPoints(at(50, 20, 21, 80, 20.5, 20.4))).toEqual([{ az: 50, alt: 20.5 }])
    expect(sweepLine(at(50, 20, 21, 22, 80))).toEqual([{ az: 50, alt: 21.5 }])
  })

  test('two samples are not enough', () => {
    expect(sweepToPoints([...at(50, 20, 20, 20), ...at(51, 30, 30)])).toEqual([{ az: 50, alt: 20 }])
    expect(sweepToPoints([])).toEqual([])
  })

  test('either side of north stays there', () => {
    expect(sweepLine([...at(359.2, 10, 10, 10), ...at(359.8, 20, 20, 20), ...at(0.3, 20, 20, 20)])).toEqual([
      { az: 0, alt: 20 },
      { az: 359, alt: 10 },
    ])
  })

  test('a skyline below level is at 0, as tree lines are', () => {
    expect(sweepToPoints(at(50, -3, -2, -1))).toEqual([{ az: 50, alt: 0 }])
  })

  test('drops points a straight line passes through, which sweepLine keeps', () => {
    const level = Array.from({ length: 360 }, (_, az) => at(az, 15, 15, 15)).flat()
    expect(sweepLine(level)).toHaveLength(360)
    expect(sweepToPoints(level).length).toBeLessThan(5)
  })
})

describe('keeping samples', () => {
  const level = (/** @type {number} */ alt) => Array.from({ length: 360 }, (_, az) => [0, 0, 0].map(() => ({ az, alt, t: 0 }))).flat()

  test('never holds more than so many for a degree, and the newest win', () => {
    let found = nothingFound()
    for (let i = 0; i < 40; i++) found = addSamples(found, level(10))
    for (let i = 0; i < 20; i++) found = addSamples(found, level(25))
    expect(Math.max(...found.map((samples) => samples.length))).toBe(MAX_SAMPLES)
    expect(unmarkedLine(found, [])).toEqual(Array.from({ length: 360 }, (_, az) => ({ az, alt: 25 })))
  })
  test('leaves what it was given alone, and puts 359.7° at north', () => {
    const before = nothingFound()
    const after = addSamples(before, [{ az: 359.7, alt: 5, t: 0 }])
    expect(before[0]).toEqual([])
    expect(after[0]).toEqual([{ az: 359.7, alt: 5, t: 0 }])
  })

  test('closing a sweep moves each sample by its own time, and to the degree it belongs to', () => {
    // North, seen first at 0° and again at 6° once the compass had drifted, and 180° half way.
    const seen = (/** @type {number} */ az, /** @type {number} */ alt, /** @type {number} */ t) => [0, 0, 0].map(() => ({ az, alt, t }))
    const found = addSamples(nothingFound(), [...seen(0, 10, 1000), ...seen(183, 20, 2000), ...seen(6, 10, 3000)])
    expect(sweepLine(closeFound(found, 1000, 3000, 6).flat())).toEqual([{ az: 0, alt: 10 }, { az: 180, alt: 20 }])
    // A second round closes only its own part.
    const again = addSamples(closeFound(found, 1000, 3000, 6), seen(92, 30, 4000))
    expect(sweepLine(closeFound(again, 3000, 5000, 4).flat())).toEqual([
      { az: 0, alt: 10 },
      { az: 90, alt: 30 },
      { az: 180, alt: 20 },
    ])
    expect(found[183]).toHaveLength(3)
  })
  test('where two rounds saw one direction, the one that had it nearer the middle of the picture counts', () => {
    const seen = (/** @type {number} */ az, /** @type {number} */ alt, /** @type {number} */ round, count = 5) =>
      Array.from({ length: count }, () => ({ az, alt, t: round, of: { round, tilt: round ? 42 : 20 } }))
    const line = (/** @type {import('./sweep.js').Sample[]} */ ...samples) => sweepLine(addSamples(nothingFound(), samples).flat())
    expect(line(...seen(50, 25, 0), ...seen(50, 25.8, 1, 9))).toEqual([{ az: 50, alt: 25 }])
    expect(line(...seen(50, 39.2, 0, 9), ...seen(50, 40, 1))).toEqual([{ az: 50, alt: 40 }])
    // Too few there, so the other stands.
    expect(line(...seen(50, 39.2, 0), ...seen(50, 45, 1, 2))).toEqual([{ az: 50, alt: 39.2 }])
    // A slow second round doesn't push the first one out.
    expect(line(...seen(50, 25, 0), ...seen(50, 26, 1, 3 * MAX_SAMPLES))).toEqual([{ az: 50, alt: 25 }])
  })
  test('closing keeps the newest of too many for one degree, though they came from another', () => {
    const many = (/** @type {number} */ az, /** @type {number} */ alt, /** @type {number} */ t) =>
      Array.from({ length: 40 }, () => ({ az, alt, t }))
    const found = addSamples(nothingFound(), [...many(4, 30, 3000), ...many(0, 10, 1000)])
    expect(closeFound(found, 1000, 3000, 4)[0]?.filter(({ alt }) => alt === 30)).toHaveLength(40)
  })

  const all = addSamples(nothingFound(), level(10))
  const gone = (/** @type {import('./sweep.js').Mark[]} */ marks) => {
    const left = new Set(unmarkedLine(all, marks).map(({ az }) => az))
    return Array.from({ length: 360 }, (_, az) => az).filter((az) => !left.has(az))
  }
  const mark = (/** @type {number} */ az, /** @type {number} */ run) => ({ az, alt: 30, t: 0, run })
  test('a mark takes the place of what was found within 1°', () => {
    expect(gone([mark(120, 1)])).toEqual([119, 120, 121])
    expect(gone([mark(120, 1), mark(130, 2)])).toEqual([119, 120, 121, 129, 130, 131])
  })
  test('two marks of one run take the place of all between them, either way round and past north', () => {
    expect(gone([mark(120, 1), mark(126, 1)])).toEqual([119, 120, 121, 122, 123, 124, 125, 126, 127])
    expect(gone([mark(2, 1), mark(357, 1)])).toEqual([0, 1, 2, 3, 356, 357, 358, 359])
    expect(gone([mark(100, 1), mark(140, 1)])).toEqual([99, 100, 101, 139, 140, 141])
  })
  test('a gap inside a run of marks is meant', () => {
    const marks = [mark(350, 1), mark(10, 1)]
    expect(unjoinedGaps([{ from: 350, to: 10 }, { from: 10, to: 40 }], marks)).toEqual([{ from: 10, to: 40 }])
    expect(unjoinedGaps([{ from: 350, to: 350 }], marks)).toHaveLength(1)
  })
})

test('a sweep round a made-up yard gives its tree line', () => {
  const trees = (/** @type {number} */ az) => 22 + 6 * Math.sin(2 * az * RAD) + 3 * Math.cos(5 * az * RAD)
  // A narrow frame, since only its middle is used.
  const width = 48
  const samples = []
  for (let heading = 0; heading < 360; heading += 2) {
    const matrix = held(heading, 20, 3)
    /** Ground is wherever a pixel looks lower than the trees that way. */
    const ground = {
      inside: (/** @type {number} */ x, /** @type {number} */ y) => {
        const aim = pixelAim(matrix, FOCAL, x, y, width, HEIGHT)
        return aim.height < trees(aim.heading ?? 0)
      },
      paint: leaves([18, 32, 14], [52, 84, 38]),
    }
    const frame = drawFrame({ width, sky: flat([120, 165, 220]), things: [ground], noise: 3, seed: heading })
    const { rows, sure } = findSkyline(frame)
    expect(sure).toBeGreaterThan(0.95)
    samples.push(...skylineSamples(rows, matrix, FOCAL, frame))
  }
  const points = sweepToPoints(samples)
  expect(sweepLine(samples)).toHaveLength(360)
  for (const { az, alt } of points) expect(Math.abs(alt - trees(az)), `at ${az}°`).toBeLessThan(1)
  for (let az = 0; az < 360; az++) expect(Math.abs(treeAltitude(points, az) - trees(az)), `at ${az}°`).toBeLessThan(1)
  // 180 pictures take about 2 s, and several times that while the machine is busy.
}, 20_000)

test('below draws what it says, so the pictures can be trusted', () => {
  const { data } = drawFrame({ width: 4, height: 8, sky: flat([200, 200, 200]), things: [below(() => 5, flat([0, 0, 0]))] })
  expect(Array.from({ length: 8 }, (_, y) => data[y * 16])).toEqual([200, 200, 200, 200, 200, 0, 0, 0])
})
