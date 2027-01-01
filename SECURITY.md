# Security

ZenithQueue runs entirely in the browser. It has no server and no accounts, and it keeps your site and tree line on your own device. There are [two exceptions](README.md#personal-data), each off until you turn it on. The forecast sends your position, rounded to about 10 km, to two weather services: Open-Meteo for cloud, haze and temperature, and Canada's for seeing. Someone who turned it on before the second was named is asked before anything goes there. AI agent access lets an agent in your browser change your site and gear and read your plans. No tool gives it your position or tree line, but the times in a plan show roughly where you are, to about 10 km from one night and about 1 km from many.

The published app also [reports unexpected errors](docs/error-reports.md) to Sentry. This is on unless your browser sends Global Privacy Control or Do Not Track. A report is built from a fixed list of fields, in `src/core/errorReport.js`, and holds nothing about your site, tree line, plans, files or keys. Sentry sees your internet address, as any website does. A way to get any of those into a report is a vulnerability, so please report it as below.

It also [counts visits](docs/visit-counts.md) with Google Analytics, with the same two ways to turn that off. Each load sends one request, made in `src/core/pageView.js`, and no script of Google's runs in the page. It holds nothing about your site, tree line, plans, files or keys, and none of the address after `#` or `?`. Google sees your internet address, as any website does, and works out a rough location from it. A way to get anything private into that request is a vulnerability too.

## Reporting a problem

Please report a vulnerability privately, not in a public issue. On the repository's **Security** tab, choose **Report a vulnerability**.

Never put coordinates, horizon files or tree lines in an issue or a report. If a report needs one to reproduce the problem, use a made-up site.

## Supported versions

Only the latest commit on `main` is supported while the app is in early development.
