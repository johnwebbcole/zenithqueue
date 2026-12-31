/**
 * How to plan a night with the app's tools and a forecast, for an AI agent. WebMCP has no way to give an
 * agent general instructions, so this is what a tool returns. The app itself asks for nothing in it.
 */
import { CLEAR_PERCENT } from './forecast.js'

/** @typedef {import('./suggest.js').Seeing} Seeing */

/**
 * What to mark a night as for each of 7Timer's seeing codes, where 1 is best. A starting point.
 * @type {{ from: number, to: number, arcsec: string, seeing: Seeing }[]}
 */
export const SEEING_BANDS = [
  { from: 1, to: 3, arcsec: 'under 1', seeing: 'steady' },
  { from: 4, to: 6, arcsec: '1 to 2', seeing: 'average' },
  { from: 7, to: 8, arcsec: 'over 2', seeing: 'poor' },
]

/**
 * @param {number} code  7Timer's, from 1 to 8
 * @returns {Seeing | null} null for any other
 */
export const seeingFor = (code) => SEEING_BANDS.find(({ from, to }) => code >= from && code <= to)?.seeing ?? null

const CLOUD_ADDRESS =
  'https://api.open-meteo.com/v1/forecast?latitude=LAT&longitude=LON&hourly=cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,dew_point_2m,temperature_2m,wind_speed_10m,wind_speed_250hPa&forecast_days=7&timezone=auto'
const SEEING_ADDRESS = 'http://www.7timer.info/bin/api.pl?lon=LON&lat=LAT&product=astro&output=json'

const bandLine = (/** @type {typeof SEEING_BANDS[number]} */ { from, to, arcsec, seeing }) =>
  `   - ${from} to ${to} (${arcsec} arcseconds): "${seeing}"`

export const GUIDE = `How to plan a night with ZenithQueue

1. Set up. Call get_setup. Ask the person for anything missing. Don't guess a position, a sensor size or the light a filter passes: look the gear up, confirm it with them, then use set_site, save_scope and save_filter. Only the person can add a tree line, on the Horizon screen.

2. Choose the place to look up. No tool says where the site is, so don't try to work it out. Ask the person for the nearest town, and use the town's position rounded to 0.1 degrees. Never send a weather service an exact position.

3. Cloud. Open-Meteo is free without a key for non-commercial use, hourly, up to 16 days ahead:
   ${CLOUD_ADDRESS}
   Count only the dark hours that get_night_plan gives. The app counts a night averaging ${CLEAR_PERCENT}% cloud or less as clear. Past about five days it is a rough guide. It has no seeing or transparency. Strong wind at 250 hPa, the jet stream, often means poor seeing, but it is only a hint.

4. Seeing and transparency. 7Timer covers the world for 3 days in 3-hour steps, free without a key for non-commercial use:
   ${SEEING_ADDRESS}
   "init" is the start in UTC (YYYYMMDDHH), and "timepoint" is hours after it. Check that "init" is recent. For both, 1 is best and 8 is worst. For its "seeing", mark the night with set_night as:
${SEEING_BANDS.map(bandLine).join('\n')}
   "transparency" runs from 1 (under 0.3 magnitudes lost per air mass) to 8 (over 1). The app has no setting for it. At 6 or more, tell the person that faint targets and broadband will suffer.

5. Second opinions. In North America, the charts at https://www.cleardarksky.com/ and https://www.astrospheric.com/ show both. Suggest that the person look at them. Don't scrape Astrospheric: its terms forbid automated access without permission.

6. Decide. Cloud comes first: a cloudy night isn't worth setting up for, however steady. Then set the seeing with set_night, call get_night_plan again, and compare the scopes. Poor seeing hurts a long focal length most. Raising that scope's minimum altitude, such as to 40 degrees, can help, but only if the person asks for it. If sources disagree, or the night is more than 3 days off so there is no seeing forecast, say so and leave the seeing as it is.

7. Report the forecast's source and age, the scope the app suggests and why, and the targets in order. The person makes the final choice.`
