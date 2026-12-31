# MCB Conditioning

A boxing conditioning app: plans each day from the weekly targets, runs the rounds with a timer and bell, and logs them. Works offline once installed. Logs stay on the phone.

## Install on iPhone

Open the site in Safari, tap Share, then Add to Home Screen.

## Files

- `data.js`: the conditioning plan and the weekly planner
- `app.js`, `app.css`, `index.html`: the app
- `sw.js`: offline support. Raise the version in `V` whenever any file changes, or phones keep the old copy.

No build step. GitHub Pages serves the `main` branch from the root folder.
