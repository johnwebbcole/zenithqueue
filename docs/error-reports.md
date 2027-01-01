# Error reports

When something in ZenithQueue breaks that the app didn't expect, it tells the app's maker, so that it can be fixed. It sends a short report to [Sentry](https://sentry.io/), a service that collects them. This is on from the start, in the app at <https://zenithqueue.jwc.dev> only. A copy you run or build yourself sends nothing.

Problems the app already handles, such as a file it can't read or a forecast it can't reach, are shown to you and not reported.

## What is sent

- The kind of error, such as `TypeError`, and the ordinary words of its message. Each number, name, file name, web address and quoted text is replaced with `[removed]`, and so is any word that isn't on a short list.
- Where in the app's code it happened: the script, function, line and column. The same goes for an error that caused it.
- The app's version, and your browser's name and main version.
- The time, and a random number that is new for each report.

For example, `Invalid time zone specified: America/Chicago` is sent as `Invalid time zone specified: [removed]`.

At most 10 reports are sent each time you open the app.

## What is never sent

Your position, even rounded, your time zone, site name, tree lines, gear, plans, targets, images, files and keys. Nor the page you were on, what you tapped, or anything that says two reports came from the same person. The reports use no cookies, and no Sentry code runs if you turn them off.

As with any website, Sentry sees your internet address, the app's address and your browser's usual headers, which can include your language. A rough location, such as a city, can be worked out from an internet address. Each report asks Sentry not to record it.

## Turn it off

Turn on **Global Privacy Control** or **Do Not Track** in your browser's privacy settings, then open the app again. Nothing is then sent, and the app works the same.

If your browser has neither, a content blocker that blocks `sentry.io` stops the reports too. So does having no connection: a report that can't be sent is dropped, not saved for later.
