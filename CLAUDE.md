# League Office (iPhone build)

This repository is the GitHub Pages copy of the League Office game, installed on the owner's iPhone as a Home Screen app. The game's source of truth is the owner's Claude artifact "League Office".

To ship an update:
1. Put the updated game HTML in `build/source.html` (read it from the artifact if this session doesn't already have it).
2. Run `python3 build/build.py`. It writes `index.html`, `manifest.webmanifest` and `sw.js` at the root.
3. Commit and push to `main`. Pages redeploys in a minute or two, and the app updates the next time it opens online.

Saves live in the phone's browser storage (IndexedDB), never in this repository. Icons are rendered from `build/icon.svg` to `icon-180.png`, `icon-192.png` and `icon-512.png`.

## Desktop edition (`desktop/`)

A Windows Electron app with its own copy of the game (`desktop/app/index.html`), deliberately separate from the web/iPhone game: changes to one are not copied to the other unless asked. Saves go to `Documents\League Office\saves`; logos are downloaded from ESPN's public team list on first launch. `.github/workflows/desktop.yml` (run by hand from the Actions tab) builds the installer on Windows and attaches it to the `desktop-v<version>` release; as of December 2026 the owner's account couldn't run Actions because of a GitHub billing lock. Without Actions, build a zip here with `npx electron-builder --win zip --x64 --publish never` (`build/afterPack.js` stamps the icon without Wine) and send it to the owner. Bump the version in `desktop/package.json` for a new release.
