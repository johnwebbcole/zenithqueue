---
name: run-zenithqueue
description: Use when asked to run, start, open, screenshot or try the ZenithQueue app, or to confirm a change works in the real app rather than only in tests.
---

# Run ZenithQueue

```sh
npm run dev      # run in the background; open the Local URL it prints
```

Use the dev server by default. It loads the example gear, and the owner's site and tree line from `private/setup.json`, which production builds never do.

To check the production build, or what a new user sees with nothing set up:

```sh
npm run build && npx vite preview     # no private data
```

The production build installs a service worker that keeps serving the version it saved. After another build, choose **Reload** when the app offers it, or clear the site's data.

## Using it

- Screens are hash routes: `#tonight`, `#targets`, `#next`, `#setup`.
- Settings are saved in `localStorage`, per port. For a clean start, clear it and reload. On the dev server, the private defaults then load again.
- Try phone width (390 px) as well as laptop width. The app is used at the telescope.
- Check the console for errors.
- Stop the server when finished.

## Privacy

The dev server shows the owner's real location and tree line. Keep screenshots of it in the scratch folder, and never attach them to an issue, a pull request or a commit. For a picture to share, use the preview build with a city-center or made-up site.
