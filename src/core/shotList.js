/**
 * What to set at the scope to shoot one target the person chose: when to start and stop, the frames
 * that fill each stretch, and how to point and frame it, on one night or several. The rows here are
 * both shown and copied, so the two can't differ, and none of them states the site's position
 * (D-49).
 */
import { positionOf } from './asiair.js'
import { shotsFor, waitMinutes } from './frames.js'
import { cameraAngle } from './framing.js'
import { TYPE_NAMES } from './gallery.js'
import { frameArcmin } from './gear.js'
import { countOptions } from './overhead.js'
import { hoursText, hoursToGo } from './progress.js'
import { MIN_WINDOW_MINUTES, clockTime, eveningName, needsMosaic, nightName } from './tonight.js'

/** @typedef {import('./gear.js').Filter} Filter */
/** @typedef {import('./gear.js').Rig} Rig */
/** @typedef {import('./target.js').Target} Target */
/**
 * One night of a target. A `ClearTarget` has the filter, windows and crossing.
 * @typedef {object} ClearNight
 * @property {string} date  the evening's, YYYY-MM-DD
 * @property {import('./sky.js').Night | null} night  null when it never gets fully dark
 * @property {Filter | undefined} filter  none when nothing in the wheel suits the target
 * @property {import('./sky.js').ClearWindow[]} windows  short ones too, with the moon already taken out
 * @property {Date | null} crossing  when it crosses the meridian, if it does that night
 * @property {number} [dropC]  the temperature drop expected that night, in °C
 * @property {string} [dropNote]  where that came from, if it wasn't typed
 * @property {number} [moonMinutes]  the clear time the moon takes from it
 */
/**
 * @typedef {object} Stretch  one go at the target
 * @property {Date} start
 * @property {Date} end
 * @property {import('./sky.js').EndReason} endsBecause
 * @property {Date | null} flipAt  the meridian flip, when it falls inside
 * @property {number} wait  minutes since the stretch before it ended, or 0 for the first
 * @property {Filter} filter
 * @property {number} seconds  of one exposure
 * @property {number} frames
 * @property {number} hours  of exposure
 */
/**
 * @typedef {object} ShotNight
 * @property {string} date
 * @property {Stretch[]} stretches  in time order, each 90 minutes or longer (D-14)
 * @property {number} frames
 * @property {number} hours
 * @property {null | 'dark' | 'filter' | 'short'} why  why there is nothing to shoot, if there isn't: it
 *   never gets dark, no filter suits the target, or no stretch is long enough
 */
/** @typedef {{ nights: ShotNight[], frames: number, hours: number }} ShotList */
/** @typedef {{ label: string, value: string }} Row */

/** @returns {{ frames: number, hours: number }} */
const totals = (/** @type {{ frames: number, hours: number }[]} */ parts) => ({
  frames: parts.reduce((sum, { frames }) => sum + frames, 0),
  hours: parts.reduce((sum, { hours }) => sum + hours, 0),
})

/** @returns {'dark' | 'filter' | 'short'} */
function whyNot(/** @type {ClearNight['night']} */ night, /** @type {Filter | undefined} */ filter) {
  if (!night) return 'dark'
  return filter ? 'short' : 'filter'
}

/**
 * @param {ClearNight[]} nights
 * @param {{ subSec: number, rig: Rig, allowances: import('./overhead.js').Allowances }} options
 * @returns {ShotList} an entry for every night given, with nothing in it when it can't be used
 */
export function shotList(nights, { subSec, rig, allowances }) {
  const listed = nights.map(({ date, night, filter, windows, crossing, dropC = 0 }) => {
    const usable = windows.filter(({ minutes }) => minutes >= MIN_WINDOW_MINUTES)
    if (!night || !filter || !usable.length) {
      return { date, why: whyNot(night, filter), stretches: [], frames: 0, hours: 0 }
    }
    const shots = shotsFor(usable, countOptions({ subSec, dropC, rig, allowances }))
    const waits = waitMinutes(usable)
    const stretches = usable.map(({ start, end, endsBecause }, i) => {
      const frames = shots[i]?.frames ?? 0
      return {
        start,
        end,
        endsBecause,
        flipAt: crossing && crossing > start && crossing < end ? crossing : null,
        wait: waits[i] ?? 0,
        filter,
        seconds: subSec,
        frames,
        hours: (frames * subSec) / 3600,
      }
    })
    return { date, why: null, stretches, ...totals(stretches) }
  })
  return { nights: listed, ...totals(listed) }
}

const framesText = (/** @type {number} */ frames) => `${frames} ${frames === 1 ? 'frame' : 'frames'}`

/**
 * @param {Stretch} stretch
 * @param {{ tz: string, minAltDeg: number }} options  the site's time zone and the scope's lowest altitude
 * @returns {Row[]} what to set for it, in the order it is needed
 */
export function stretchRows({ start, end, endsBecause, flipAt, wait, filter, seconds, frames, hours }, { tz, minAltDeg }) {
  const reasons = {
    trees: 'when it goes behind the trees',
    low: `when it drops below ${minAltDeg}°`,
    dawn: 'at dawn',
    moon: 'when the moon spoils it',
  }
  const waited = wait ? `, ${wait} minutes (${wait * 60} seconds) after the last one stops` : ''
  return [
    { label: 'Start', value: `${clockTime(start, tz)}${waited}` },
    { label: 'Stop', value: `${clockTime(end, tz)}, ${reasons[endsBecause]}` },
    { label: 'Meridian flip', value: flipAt ? clockTime(flipAt, tz) : 'none before it stops' },
    { label: 'Filter', value: filter.name },
    { label: 'Exposure', value: `${seconds} s × ${framesText(frames)}` },
    { label: 'Adds up to', value: `${hoursText(hours)} h of exposure` },
  ]
}

/** @returns {string} how much of the frame it fills, by whichever side is the tighter fit */
function fitText(/** @type {Target} */ target, /** @type {Rig} */ rig) {
  if (needsMosaic(target, rig)) return 'larger than the frame: one picture holds only part, so it needs a mosaic'
  const frame = frameArcmin(rig)
  const [long, short] = target.sizeArcmin
  const [longShare, shortShare] = [long / Math.max(...frame), short / Math.min(...frame)]
  const share = Math.round(100 * Math.max(longShare, shortShare))
  return `${share < 1 ? 'under 1' : share}% of the frame’s ${longShare > shortShare ? 'long' : 'short'} side`
}

/**
 * @param {Target} target
 * @param {{ rig: Rig, angle?: number }} options  `angle` is the camera angle saved for this target and scope
 * @returns {Row[]} how to frame and point at it, then what it is. The same on every night.
 */
export function targetRows(target, { rig, angle }) {
  const { ra, dec } = positionOf(target)
  const [long, short] = target.sizeArcmin
  const none = long === short ? 'none set. It is round, so any angle suits it' : 'none set'
  const others = target.names.slice(1).join(', ')
  return [
    { label: 'Camera angle', value: cameraAngle(target, frameArcmin(rig), angle) ?? none },
    { label: 'RA', value: `${ra} (J2000)` },
    { label: 'Dec', value: `${dec} (J2000)` },
    { label: 'Size', value: `${long} × ${short} arcminutes, ${fitText(target, rig)}` },
    ...(others ? [{ label: 'Also called', value: others }] : []),
    { label: 'Type', value: TYPE_NAMES[target.type] },
  ]
}

/**
 * @param {ShotList} list
 * @param {import('./score.js').Progress} [progress]  hours collected and wanted
 * @returns {Row[]} how far these frames get towards the goal, or nothing when there is none
 */
export function goalRows(list, progress) {
  if (progress?.goalHours === undefined) return []
  const { hours, goalHours } = progress
  if (hours >= goalHours) return [{ label: 'Goal', value: 'reached' }]
  const after = hours + list.hours
  const left = after >= goalHours ? 'reached with this' : `${hoursToGo(after, goalHours)} h after this`
  return [{ label: 'Goal', value: `${hoursToGo(hours, goalHours)} h to go${list.frames ? `, ${left}` : ''}` }]
}

/** @param {ShotList} list @returns {Row} what it adds up to, and over how many nights when there are several */
export function totalRow({ nights, frames, hours }) {
  const used = nights.filter(({ why }) => !why).length
  const over = nights.length > 1 ? `, on ${used} of ${nights.length} nights` : ''
  return { label: 'In all', value: `${framesText(frames)}, ${hoursText(hours)} h of exposure${over}` }
}

/** Why a night gives nothing, as a whole line. */
export const NOTHING = {
  dark: 'Never fully dark',
  filter: 'No filter in the wheel suits it',
  short: `Not clear for ${MIN_WINDOW_MINUTES} minutes in one stretch`,
}

/**
 * The whole list as plain text, for a notes app or paper.
 * @param {Target} target
 * @param {ShotList} list
 * @param {{ rig: Rig, tz: string, angle?: number, progress?: import('./score.js').Progress }} options
 * @returns {string}
 */
export function shotListText(target, list, { rig, tz, angle, progress }) {
  const lines = (/** @type {Row[]} */ rows) => rows.map(({ label, value }) => `${label}: ${value}`)
  const goes = list.nights.reduce((sum, { stretches }) => sum + stretches.length, 0)
  const nights = list.nights.map(({ date, stretches, why }, n) =>
    [
      // The day of the week tells nights apart at a glance.
      `Evening of ${list.nights.length > 1 ? `${nightName(date).split(',')[0]}, ` : ''}${eveningName(date)}`,
      ...(n ? [] : [`Scope: ${rig.name}`]),
      ...(why ? [NOTHING[why]] : []),
      ...stretches.flatMap((stretch, i) => [
        ...(stretches.length > 1 ? [`Stretch ${i + 1} of ${stretches.length}`] : []),
        ...lines(stretchRows(stretch, { tz, minAltDeg: rig.minAltDeg })),
      ]),
    ].join('\n'),
  )
  const sums = lines([...(goes > 1 || nights.length > 1 ? [totalRow(list)] : []), ...goalRows(list, progress)])
  // One night's sums follow on from it. Several nights' stand apart.
  const body = nights.length === 1 ? [[...nights, ...sums].join('\n')] : [...nights, sums.join('\n')]
  return [target.names[0] ?? target.id, ...body, lines(targetRows(target, { rig, angle })).join('\n')].filter(Boolean).join('\n\n')
}
