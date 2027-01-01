# Targets

The **Targets** screen shows what is worth shooting on one night from your site, as pictures in your scope's frame: everything that stays clear of your trees and the moon for at least 90 minutes in one stretch, best first.

![On a phone, the Targets tab opens a list of targets, each with a picture, here a made-up one. Tapping Save pictures for use without a connection keeps them on the phone. Tapping the first score shows its five parts, and typing m31 in the Name box leaves the Andromeda Galaxy.](media/targets.gif)

Set your site, import your tree line and set up a scope and a filter first, on [Horizon and gear](horizon-and-gear.md). Until you do, the screen says which is missing and links there.

## See a night's targets

1. Open **Targets**.
2. Choose the **Scope**. It starts on the one you [set up for that night](tonight.md), or else the first. Looking through another here doesn't change your choice on Tonight.
3. **Evening of** starts at tonight. To plan another night, pick the date the evening falls on, at your site. For the night of January 8 into January 9, pick January 8. Until the sun rises at your site, "tonight" still means the night that began the evening before. **Previous night** and **Next night** step a night at a time, and **Tonight** brings you back.

For example, for downtown Chicago, pick January 8, 2027: the line above the list says when it gets fully dark and when dawn begins, and the targets follow, the one with the highest score first.

## Choose a target for several clear nights

![On a phone, Several nights shows a box for each night from January 5 to 9. Unticking January 7 leaves it out, and each target then shows its hours in all and on each night. The Rosette Nebula's page lists the times and frames for the four nights left, and Copy shot list says Copied.](media/clear-nights.gif)

When a forecast promises a run of clear nights, see which targets make the most of all of them.

1. On **Targets**, choose the **Scope**, set **Evening of** to the first night, and tap **Several nights**. Five nights show, all ticked.
2. Set **Through the evening of** to the last one. A run can have up to 14 nights.
3. Untick any night you expect to be cloudy. Go by the forecast you use, or let the app [fetch one](#use-a-cloud-and-temperature-forecast).
4. Open a target. **Shoot this** adds up the ticked nights, then has each one's times and frames. Tap a night to open or fold it.
5. Tap **Copy shot list** for all the ticked nights as text.

For example, for downtown Chicago, choose January 5 to 9, 2027, with the FLT 91, untick January 7 and open the Rosette Nebula. It lists January 5, 6, 8 and 9, with the frames and hours of all four together.

- **Order:** each night, a target's clear hours are multiplied by its score that night, and the targets with the highest total come first. So a target that suits your scope can come ahead of one with more hours. The card shows the hours in all and the average score, not the total the order uses, so neither one alone falls steadily down the list. With just one night ticked, the highest score comes first, as for a single night.
- **Boxes on each card:** one for each night, with its clear hours. `0` means it isn't clear for 90 minutes in one stretch that night, and `off` means the night isn't ticked.
- **Not dark** under a night's box means it never gets fully dark then, so it adds nothing.
- **Time available**, among the [filters](#narrow-the-list), means the hours of all the ticked nights together.
- **The ASIAIR** plans one night at a time, so each night has its own **Copy for the ASIAIR**.
- **Temperature drop overnight** is set for each night, by you or by the [forecast](#use-a-cloud-and-temperature-forecast). The filter and exposure length are the same for all of them.
- **Goal** counts the hours of all the ticked nights.
- **Show the night of** changes which night the chart on the target's page draws.
- **Previous night** and **Next night** move the whole run by a night.

A run of nights can take a few seconds to work out on a phone, and the screen says how far it is. Unticking a night, or going back to a scope or night already worked out, takes no more work. **One night only** goes back to a single night. **Tonight** keeps planning one night, the first of the run, and looking at a run doesn't choose a scope for any night.

## Use a cloud and temperature forecast

![On a phone, ticking Use a cloud and temperature forecast under the boxes for January 5 to 9 puts the cloud under each one, such as 10% cloud. January 7 and 9, at 85% and 60%, are no longer ticked. January 6, unticked by hand, stays unticked.](media/cloud-forecast.gif)

The app can fetch a forecast, tick the nights that look clear, fill in how far each night will cool, and show [cloud, transparency and seeing by the hour](#cloud-transparency-and-seeing-by-the-hour) under each target's chart. It is off until you turn it on, and while it is off the app never contacts a weather service.

1. On **Targets**, choose [several nights](#choose-a-target-for-several-clear-nights).
2. Under the boxes, tick **Use a cloud and temperature forecast**. Each night then shows its average cloud while it is fully dark, such as **20% cloud**. Those with 30% or less are ticked, and the others unticked.
3. Tick or untick any night yourself. A night you have set stays as you set it, whatever the forecast says.
4. On a target's page, each night's **Temperature drop overnight** is [filled in from the forecast](tonight.md#let-the-forecast-fill-in-the-drop), unless you type one, and the chart has the cloud, transparency and seeing of the night it shows.

For a single night, the same box is under **Temperature drop overnight**, on Tonight and on a target's page. It is one setting, wherever you change it.

For example, for downtown Chicago, tap **Several nights** for tonight and the four nights after it, then tick **Use a cloud and temperature forecast**. Any night over 30% loses its tick.

**What it sends:** your position, rounded to 0.1° or about 10 km, to two public weather services: [Open-Meteo](https://open-meteo.com/), and Canada's weather service for the seeing. For downtown Chicago that is latitude 41.9 and longitude -87.6. Canada's gets it as a small box around that point, with each hour asked for, and those are the dark hours at your site. Nothing else about your site goes: not its name, elevation, time zone, exact position or tree line. As with any website, each service also sees your internet address and what kind of browser you use. Open-Meteo can keep its logs for up to 90 days.

**If you turned the forecast on before it had seeing,** the app asks **Add seeing by the hour?** under the box. Until you tap **Add seeing**, nothing goes to Canada's weather service. **No thanks** is remembered, and everything else works as before. To change your mind, tick or untick **Show seeing too**.

- **When it asks:** only while Tonight, a target's page or a list for several nights is open, and at most once an hour. Seeing is asked for only when a chart is on screen, for the night it shows, one short request for each dark hour, and then not again for 6 hours. It says when the forecast was fetched. Scores and the choice of targets don't use it. Frame counts use only its temperatures. The haze is a second request to the same service, made with the first.
- **No forecast** means the forecast doesn't cover that whole night. It reaches about 15 nights ahead, and past about five days it is a rough guide, with no haze. A night without one starts ticked. Tonight can say it too, if you first fetch a forecast after dark.
- **With no connection**, the last forecast shows with its age, and the boxes work as before.
- **A new site** drops the forecast, unless its rounded position is the same.
- **To turn it off**, untick **Use a cloud and temperature forecast**. That also deletes the saved forecast. To stop only the seeing, untick **Show seeing too**, which deletes what was saved of it. Your browser may keep its own copy of Canada's answers for an hour or more, as it does of web pages. Clearing its cache removes that.

| It says | What to do |
| --- | --- |
| **Open-Meteo couldn’t be reached** | Check the connection, then tap **Try again**. |
| **Open-Meteo sent no usable forecast** | The service has a problem or is busy. Tick the nights and type the drop yourself, and try again later. |
| **Astrospheric couldn’t be reached**, **didn’t accept this key**, or another reason it gave nothing | See [Use your own Astrospheric key](#use-your-own-astrospheric-key). The free services fill the rows meanwhile. |
| **Canada’s weather service couldn’t be reached for the seeing**, or **sent no usable seeing forecast** | The other rows still work. Tap **Try again**, or leave it: the app tries again after 5 minutes. |
| **No forecast reaches these nights**, or **this night** | They are past, or more than 16 days away. Nothing was sent. |

### Cloud, transparency and seeing by the hour

![On a phone, the page of the Jellyfish Nebula for January 5, with rows of cells for cloud, transparency and seeing under its chart. The cloud goes from 0% at dark to 90% before dawn, the transparency is good, then fair, and the seeing goes from average to poor, with striped cells where it is cloudy.](media/sky-rows.gif)

With the forecast on, three rows of cells go under the chart on a target's page, and under each target's chart on [Tonight](tonight.md) once you have chosen a scope. They line up with the chart, so you can see whether a target's clear stretch falls in a clear part of the night. Each cell is an hour, centered on it: the one under **10 PM** runs from 9:30 to 10:30. The first and last are cut short at dark and dawn.

| Row | The number | Dark blue | Mid blue | Pale |
| --- | --- | --- | --- | --- |
| **Cloud** | How much of the sky is covered, in percent | Clear: 30% or less | Some: up to 70% | Cloudy: over 70% |
| **Transparency** | How much of a star's light gets through straight overhead, in percent | Good: about 76% or more | Fair: about 63% or more | Poor: less |
| **Seeing** | How steady the air is, from 1 to 5 | Good: 4, or excellent: 5 | Average: 3 | Poor: 2, or very bad: 1 |

Beside each name is the same in words, such as **Cloud 5 to 40%**, **Transparency good, 78 to 82%** or **Seeing poor to average, 2 to 3 of 5**. A number with no room in its cell is left out. On a target's page the forecast's age is under the rows, and on Tonight it is above the first chart.

- **Transparency** is worked out from the haze in the air: smoke, dust and pollution. Clean air alone takes about 11%, so it never goes above 89%. It leaves out thin cloud, so a night can have good transparency and still be cloudy. Read the two rows together. It is for straight overhead, and lower down there is more air to look through.
- **Seeing** is how much the air blurs a star, straight overhead. Poor is about 3 to 4 arcseconds, average 1 to 2, and good under 1. It matters most at a long focal length. A **striped cell** is an hour when it is forecast to be cloudy, so there is no seeing to give. It isn't bad seeing.
- **Where seeing comes from:** Canada's weather service, which covers North America for about 3 days ahead. It is tuned to telescopes of 28 and 35 cm, so it may look slightly pessimistic for a smaller one, and it is less sure in mountains.
- **No seeing forecast here** means your site is outside that area.
- **An empty cell** is an hour with no forecast.
- **No forecast** in place of a row says why. The most common reason is that haze ends about 5 days after it is fetched, so a night 8 days away has cloud only. Seeing ends after about 3. If you first open a chart during the night, its seeing may lack the hours already over.
- **Haze can fail by itself.** The rest of the forecast still works, the last haze shows with its own age, and the app asks again when the forecast is next due, about an hour later.
- **With your own Astrospheric key**, the rows come [from there instead](#use-your-own-astrospheric-key), and each one names its source.
- **Only for looking at:** scores, plans, ticked nights and the suggested scope don't use these rows. To have the seeing count, mark it yourself under **Seeing tonight** on [Tonight](tonight.md).

For example, for downtown Chicago, open the Jellyfish Nebula for tonight and tick **Use a cloud and temperature forecast** under **Temperature drop overnight**. If the cells turn pale at midnight, shoot what is clear of your trees before then.

### Use your own Astrospheric key

If you are an [Astrospheric](https://www.astrospheric.com/) Professional member, the three rows can come from Astrospheric, with your own API key. Everything in the app works without one. Astrospheric didn't make ZenithQueue and doesn't endorse it.

1. Turn on **Use a cloud and temperature forecast**.
2. Under it, or under **Forecast** on [Horizon and gear](horizon-and-gear.md#astrospheric-key), open **Use my Astrospheric Pro key**, type or paste your key, and tap **Save key**. It then shows only as **Key saved**.
3. Open a target's page, or choose a scope on Tonight. Each row ends **From Astrospheric**, and the line under the rows, or above the charts on Tonight, has its age and the credits you have left this month.

For example, for downtown Chicago, save your key and open the Jellyfish Nebula for tonight. Transparency might read **above average to average, 7 to 12. Lower is better. From Astrospheric.**

**What it sends:** your key and your position, rounded to 0.1° or about 10 km, straight from your browser to Astrospheric, with the names of the three rows. For downtown Chicago that is latitude 41.9 and longitude -87.6. Nothing else about your site goes. It asks only while a chart is open for a night it can cover, and at most once an hour unless you ask it to try again. That one answer covers every night in reach.

**Where the key is kept:** in this browser, on this device. It is in no backup, and no AI agent tool can read it. Anyone who can use this browser profile could find it, so don't save it on a shared computer. **Remove key** deletes it and everything it fetched. Turning the forecast off stops all use of the key, but keeps it for next time.

**Two kinds of transparency.** They run opposite ways, so read the words first:

| Source | Number | Good | Fair | Poor |
| --- | --- | --- | --- | --- |
| Open-Meteo, from haze | Percent of light that gets through. **Higher** is better | 76% or more | 63 to 75% | Under 63% |
| Astrospheric | Its own scale, with no unit. **Lower** is better | Excellent: 0 to 5. Above average: 6 to 9 | Average: 10 to 13 | Below average: 14 to 23. Poor: 24 to 27 |

Above 27 on Astrospheric's scale is cloudy, and gets a striped cell. Its number also counts water vapor and thin cloud, which the percent doesn't. Its seeing uses the same 1 to 5 as the row above.

**When Astrospheric can't fill a row,** the free services do, and the line with the forecast's age says why. Seeing then comes from Canada's weather service, but only if you agreed to that. Saving a key doesn't agree to it.

| You see | What to do |
| --- | --- |
| **Astrospheric didn’t accept this key** | Check it against your Astrospheric account, then save the corrected one. The app doesn't ask with the old one again. |
| **Astrospheric says this key has no credits left** | Wait for the first of the month, when they come back. Other apps that use your key spend the same credits. |
| **Astrospheric couldn’t be reached**, or **sent no usable answer** | Tap **Ask Astrospheric again**, or leave it for an hour. |
| **Astrospheric is taking no more requests for now** | Nothing. The app asks again within the hour. |
| **Astrospheric doesn’t cover this place** | It covers North America, Greenland, Iceland, Ireland and the UK. Remove the key if your site is elsewhere. |
| **Astrospheric doesn’t reach the end of this night** | Nothing. It goes about 3 days ahead. |

Averages for each night, ticked nights and the temperature drop still come from Open-Meteo.

## Save the pictures

With a connection, the pictures show as you browse, each one fetched as it comes near the screen. Browsing doesn't save them for later, so save them before going where there is no signal.

1. With a connection, open **Targets**.
2. Tap **Save pictures for use without a connection**. The button says how much it will download, about 116 MB.
3. Wait for **Saved: the previews work offline.** You can use other screens meanwhile, but keep the app open.

If it stops, what it says tells you what to do. Then tap **Try again**: it fetches only what is missing.

| It says | What to do |
| --- | --- |
| **The download stopped** … **Check the connection** | The connection was lost, or a file didn't arrive whole. Try again with a better one. |
| **There is no more room on this device for the pictures** | Free some space on the device. |
| **This browser wouldn’t store the pictures** | A private window can do this. Use an ordinary window, or [add the app to your home screen](offline.md#add-it-to-your-home-screen). Pictures still show while you have a connection. |

Saving also asks the browser to [keep your data](offline.md#keep-what-you-saved).

Without a connection, a picture that isn't saved leaves an empty frame saying **No connection, and this picture isn’t saved on this device.** **This picture couldn’t be fetched** means the server didn't send it, so reload later. **No preview** means there is no picture of that target for this scope and filter. If every frame says **No preview** and there is no **Save** button, this copy of the app was built without pictures, which [the preview maker](../tools/previews/README.md) makes.

Saving changes only the pictures. Scores, the filter suggested and the plan are the same before and after.

## Read a picture

- It is the whole frame of the chosen scope, so a target looks as large in it as it will in yours. It isn't turned to suit the target.
- It shows the **Filter** named under it.
- **Survey data** means it is worked out from sky survey maps, not photographed through your filter. Every picture of a line uses the same brightness scale, so a faint target looks faint.
- **Broadband image** means an ordinary color picture. Broadband filters get one, and so does a target the narrowband survey doesn't cover: below −16° declination, or too small for it. The reason is written there.
- The source and license are under each picture, and the full credits at the foot of the screen. **All credits** there opens [the credits page](horizon-and-gear.md#credits-and-licenses).

## Find a target

Type part of any of its names in **Name**, above the list. Capitals, spaces, hyphens and apostrophes don't matter, so `ngc7000`, `sh2 101` and `thors helmet` all work. A target whose whole name you typed comes first.

For example, for downtown Chicago on January 8, 2027, type `m31` for the Andromeda Galaxy. Type `lagoon`, and the screen says the Lagoon Nebula isn't clear for 90 minutes that night and links to [its page](#see-why-a-window-starts-and-ends), where **Best months** shows when it is. Up to five such targets are named.

## Narrow the list

**Filter** keeps the targets that filter suits best, **Time available** those with at least that many hours that night, and **Type** one kind of object. Once [hours are imported](horizon-and-gear.md#import-collected-hours), **Not shot yet** keeps those with none. On a phone, tap **Filters** to see them. They and the name stay set while the app is open.

For example, for downtown Chicago on January 8, 2027, set **Type** to **Planetary nebula** to see only those. If nothing matches, tap **Clear filters**.

## Read a target

- **Score** is out of 100, for the chosen scope. Tap it to see [its parts](#see-what-makes-the-score), and again to close them.
- **Filter** is the one in that scope's wheel that suits the target best. Galaxies, star clusters and reflection nebulae get a broadband filter. Other nebulae get a dual-band one: the brightest for that target, going by the [signal](#see-what-makes-the-score) in each. A filter that passes SII has to be clearly brighter than one that doesn't, by at least 1.25 of the 25 points for signal, or the Ha/OIII filter is chosen. Each line is measured against its own full mark, which makes SII look stronger than it is.
- **The bar** runs from full dark on the left to dawn on the right. The colored parts are when the target is clear. Every bar uses the same scale, so you can compare them.
- **The times** under it are on your site's clock, even if this device is set to another time zone. They are worked out in 5-minute steps.
- **Ends** says why each stretch stops:

| It says | What happens then |
| --- | --- |
| ends: trees | The target goes behind your trees, or comes within 2° of them |
| ends: too low | It drops below 30° above the horizon |
| ends: dawn | The sky starts to brighten |
| ends: moon | The moon starts to spoil it, as explained [below](#how-the-moon-counts) |

A target can have more than one stretch, such as one either side of a tall tree. All of them are shown, but at least one must reach 90 minutes. Two shorter ones don't add up.

**Mosaic** means the target is bigger than one picture through the chosen scope. It stays in the list.

Targets that are tiny in the scope's picture stay in the list too, with their scores, but [Tonight's plan may leave them out](tonight.md#read-a-plan).

## See what makes the score

| Part | Points | Full marks when |
| --- | --- | --- |
| Clear time | 30 | It is clear for 4 hours or more, counting only stretches of 90 minutes or longer |
| Fit in the frame | 25 | Its long side is at least 25% of the picture's short side and at most 80% of its long side. Smaller targets lose points as they fill less of it, except on a scope with an image scale under 1 arcsecond per pixel, such as the EdgeHD 8: there they keep most of the points if they span 250 pixels. Larger ones lose points gradually, down to none at twice the long side, so a mosaic can still get all or most of them |
| Signal in the filter | 25 | It is bright in every line the filter passes, going by its brightest parts and not its average |
| Altitude | 10 | It averages 60° or more above the horizon. At 30° it gets none |
| Unfinished project | 10 | Your hours on it are under its [goal](#hours-and-goals), or it has no goal |

The app comes with each target's brightness, measured from the narrowband survey. Through a broadband filter, and for a target the survey doesn't cover, signal says **not rated** and gets half marks, 12.5 points.

For example, for downtown Chicago on January 8, 2027, tap the Jellyfish Nebula's score with the EdgeHD 8, then with the FLT 91. It is larger than the first scope's picture, so it gets only 15.5 of the 25 points for fitting the frame. In the second it fits well and gets all 25.

## Hours and goals

A target's page ends with **Collected hours**: how many you have in each filter, once you [import them](horizon-and-gear.md#import-collected-hours), and a box for the **Goal, in hours**. There is one goal for a target, counting every filter and scope. Leave it empty for none.

For example, with 4.5 hours on the Little Dumbbell Nebula, type `10`: it says **5.5 h to go**, and its card in the list says **Collected: 4.5 of 10 h**. Once you reach the goal, the target loses the 10 points for an unfinished project, on **Targets**, **Tonight** and **Next up**.

## How the moon counts

The moon takes away time, not points. A target can be good until the moon rises.

- **Broadband filters** need the moon below the horizon.
- **Dual-band filters** need the target at least 40° from the moon, but only while the moon is up and more than half lit.

For example, for downtown Chicago on January 25, 2027, the moon rises at 9:12 PM. The Triangulum Galaxy says **ends: moon** at 9:10 PM, unless your trees end it sooner, while nebulae far enough from the moon go on.

## See why a window starts and ends

![On a phone, tapping the Jellyfish Nebula opens its page, with the scope and date above a chart of its altitude from dark to dawn. It is clear until the curve comes down to the trees at 3:25 AM.](media/target-detail.gif)

Tap a target in the list. Its page draws the night from full dark on the left to dawn on the right, with height in degrees above the horizon. Along the bottom are the times of **Dark** and **Dawn** and the hours between, on your site's clock. The page has the same **Scope** and **Evening of** controls as the list, so you can compare scopes and nights without leaving it. The link at the top names the screen you came from, such as **Back to Targets** or **Back to Tonight**, and returns there with the same scope and date.

| On the chart | What it is |
| --- | --- |
| Curve | The target's altitude through the night |
| Pale orange along the curve, on a shaded band | When it is clear to shoot, with the start and end times written beside the edges |
| Green | Your trees in whatever direction the target is at that moment. It is not a picture of one side of your yard, because the direction changes as the target moves |
| Thin green dashed line | 2° above those trees |
| Blue dashed line | The lowest altitude, 30° |

A key under the chart has a sample of each. The target is clear only while the curve is above both lines and the moon allows it. For example, for downtown Chicago on January 8, 2027, open the Jellyfish Nebula: the chart shows when it gets high enough, and whether your trees or dawn end its night.

With the [forecast](#cloud-transparency-and-seeing-by-the-hour) on, rows for cloud, transparency and seeing are under the chart too.

Under the chart, the page says how much clear time the moon takes, if any. The curve has no pale stretch there, even above both lines.

A target's page has its own address, so you can reload it or bookmark it. The address holds the date and the scope you are looking at, and nothing about your site. For example, one ending `#targets/m1?date=2027-01-08&scope=f4` opens the Crab Nebula for the evening of January 8, 2027, through the FLT 91. The date is left out for tonight, so opening the app from such a bookmark shows whichever night is tonight then. The scope is left out when it is the one for that night. For [several nights](#choose-a-target-for-several-clear-nights) it also holds the last night and the ones you ticked or unticked, such as `#targets/m1?date=2027-01-05&through=2027-01-09&off=2027-01-07`.

## Which way it is

A target's direction tells you which trees matter, and lets you check where the scope points against the sky.

- **The letters** along the top of the chart are the eight compass directions, **N**, **NE**, **E** and so on. Each is over the middle of the time the target spends that way. A letter with no room is left out, such as when a target passing nearly overhead swings round quickly.
- **The line under each clear stretch** gives the direction and the height above the horizon at its start and end, such as **From east, 46° up, to west, 30° up**.
- **True north:** directions are from true north, not magnetic north. If your phone's compass is set to magnetic north, it reads differently by the variation where you are.

For example, for downtown Chicago on January 8, 2027, open the Tadpoles Nebula. With no trees in the way, it starts in the east, passes south around 10 PM and ends in the west. The Owl Nebula stays to the north all night.

## Get what you need to shoot it

![On a phone, the Rosette Nebula's page lists when to start and stop, the flip, the filter and the frames. Copy for the ASIAIR and Copy shot list each say Copied when tapped.](media/shoot-this.gif)

Under the chart, **Shoot this** has everything to set for that target on that night with that scope. It is there for any target you open, whether or not Tonight's plan has it, and it changes nothing on Tonight's plan.

1. Choose the **Scope** and **Evening of** at the top of the page.
2. Tap **Copy for the ASIAIR**. In the ASIAIR app on the same phone or tablet, open a plan and use its import to paste. Only the name and position go across.
3. Set the rest in the ASIAIR from the list: when to **Start**, the **Filter**, the **Exposure** with its number of frames, and the **Camera angle**.

For example, for downtown Chicago on January 8, 2027, open the Rosette Nebula with the FLT 91. The list gives the Optolong L-eXtreme, the flip at 11:09 PM, when to start and stop above your trees, and the frames that fill that time.

| In the list | What it is |
| --- | --- |
| **Start** and **Stop** | The clear stretch, on your site's clock, and what ends it. Only stretches of 90 minutes or more count |
| **Meridian flip** | When the mount has to turn over. The frames don't allow for the time that takes |
| **Exposure** | The length of each frame and how many fit |
| **Adds up to** | The hours of exposure in those frames |
| **Goal** | The hours still to go, before and after this night. It shows only if you set a [goal](#hours-and-goals) |
| **Camera angle** | The one you set in [Framing](#frame-it), or one that suits the target. With neither, it says **none set**, and **Set it in Framing** takes you there |
| **RA** and **Dec** | Its position (J2000), to type by hand. **Copy coordinates** copies it in plain words |
| **Size** | In arcminutes, with how much of the frame it fills, or that it needs a mosaic |

**Copy shot list** copies the whole list as plain text for a notes app. It names your scope but not your site or where it is.

### Change the filter or exposure

Under the list, pick another **Filter** from the wheel. The chart and the times follow, since [the moon counts](#how-the-moon-counts) differently for each. The choice lasts until you leave the page.

**Exposure length** and **Temperature drop overnight** are the same ones as [on Tonight](tonight.md#copy-the-plan-to-the-asiair), so changing one here changes it there. The frames are counted the same way too.

### Two stretches, or none

If trees split the night, each stretch has its own start, stop and frames, and the ASIAIR text has a line for each. The second start says how long to wait. Delay that line by the wait if your ASIAIR lets you, or make each stretch a plan of its own.

If it says **It isn't clear for 90 minutes in one stretch that night**, tap **See its best months** to find when it is. If the moon is the reason, try another filter or a night when it is less full. The position is there to copy either way.

## Frame it

![On a phone, the Andromeda Galaxy's page shows a made-up picture with the camera's frame over it, laid along the galaxy at 125°. Dragging the slider turns the frame to 42°, and Forget it turns it back.](media/framing.gif)

Under **Shoot this**, **Framing** shows the target in the frame of the scope you are looking at, north up and east left, with the frame drawn over it.

- **Picture through** changes the picture to another filter in that scope's wheel. The one marked **suits it best** is the one the list uses.
- Turn the frame with the slider, or type the **Camera angle**. It is where the top of the frame points, in degrees from north through east, so at 0° a frame's long side runs east to west. Turning it 180° more frames the same sky.
- For a target with an angle on record, so far only galaxies, the frame starts with its long side along the target's. Others start at 0°.
- The angle you set is saved for that target and scope, goes into your [backup](horizon-and-gear.md#back-up-and-restore), and is listed in [Shoot this](#get-what-you-need-to-shoot-it) and on the [checklist](tonight.md#copy-a-plan-to-the-asiair). **Forget it** goes back to the suggested angle.
- Match the camera to the angle after the first plate solve.

The picture reaches far enough past the frame to fill it at any angle. To see it without a connection, [save the pictures](#save-the-pictures) first. If it says **The picture covers only the frame at 0°**, the corners of a turned frame can fall on black: your saved pictures are older ones, so [save them again](#save-the-pictures).

For example, from downtown Chicago choose the FLT 91 on **Targets** and open the Andromeda Galaxy: the frame starts at 125°, along the galaxy.

**See others' images on AstroBin** searches AstroBin for the target's name and the chosen filter. It opens in the browser and needs a connection. Everything else on the page works offline, with the pictures [saved](#save-the-pictures).

## Keep your own images beside it

Tap **Add your image** and pick a finished picture of the target, such as a JPEG or PNG. A copy no more than 1,600 pixels on its long side is kept on this device. **Remove**, then **Remove again to confirm**, deletes that copy.

Backups don't hold these images, so keep your originals. Clearing the browser's data removes them, and a browser can [clear it on its own](offline.md#keep-what-you-saved). If it says **There is no more room on this device for the image**, free some space. If it says **This browser wouldn’t store the image**, use an ordinary window rather than a private one, or add the app to your home screen. If it says **That file isn't an image this browser can read**, save it as a JPEG or PNG first.

## Pick a month

**Best months** has a bar for each month of the year you are looking at: the hours in the longest stretch the target is clear of your trees and above the lowest altitude, on the night of the 15th. The moon is left out, since it moves too much to make a season. Orange months reach 90 minutes, and a dash means it never gets fully dark that night. The underlined month is the one you are looking at.

## If the list is empty

| The screen says | What to do |
| --- | --- |
| It never gets fully dark on that date | Far from the equator, summer nights can stay in twilight. Pick another date. |
| Nothing is clear for 90 minutes in one stretch | Pick another date, further from the full moon, or check your tree line on the **Horizon** screen. |
| Choose a date | The date field is empty. Fill it in. |
| No night is ticked | Tick at least one night, or tap **One night only**. A [cloud forecast](#use-a-cloud-and-temperature-forecast) unticks every cloudy night. |
| No target matches these filters | Tap **Clear filters**, which empties **Name** too. |
| No target clear that night has that in its name | Check the spelling, or follow the link to a target that isn't clear. |
