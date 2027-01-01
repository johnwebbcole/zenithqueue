# Visit counts

The app's maker wants to know whether anyone uses ZenithQueue, and roughly how often. So when you open it, your browser tells [Google Analytics](https://marketingplatform.google.com/about/analytics/), a service of Google's that counts visits, that the page was viewed. This is on from the start, in the app at <https://zenithqueue.jwc.dev> only. A copy you run or build yourself sends nothing.

It is one request each time the app is loaded, once the page is up. Moving between screens sends nothing.

## What is sent

- The app's address, without anything after `#` or `?`: `https://zenithqueue.jwc.dev/`.
- If another website linked you to the app, that site's address, without the page you were on. A link from `https://forum.example/threads/123` is sent as `https://forum.example/`.
- Your browser's language, such as `en-us`, and your screen's size, such as `390x844`.
- The time, and a random number that is new each time.
- That it is a page view and the start of a first visit, which property of the maker's it is for, and a mark that it isn't for personalizing ads.

## What is never sent

Your position, even rounded, your time zone, site name, tree lines, gear, plans, targets, images, files and keys. Nor which screen, date or target you are looking at, or what you tap. The app reads no cookie or saved data to make the request, and sets no cookie. None of Google's code runs in the app.

As with any website, Google sees your internet address and your browser's usual headers, which name the browser and the system it runs on, and can include your language. From the internet address Google works out a rough location, such as a city. That comes from your connection, not from anything you saved. Google says that Google Analytics 4 [doesn't log or store internet addresses](https://support.google.com/analytics/answer/2763052).

## What the numbers mean

Nothing is kept to recognise you by, so each load counts as a new visitor. Opening the app three times in an evening counts as three. In Google Analytics, "users" means loads, not people.

## Turn it off

Turn on **Global Privacy Control** or **Do Not Track** in your browser's privacy settings, then open the app again. Nothing is then sent, and the app works the same.

If your browser has neither, a content blocker that blocks `google-analytics.com` stops it too. So does having no connection: a visit that can't be sent is dropped, not saved for later.
