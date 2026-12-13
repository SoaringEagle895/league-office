# League Office for Windows

The desktop edition of League Office, with its own copy of the game logic and a broadcast-style interface.

- Saves: `Documents\League Office\saves` (one folder per save)
- Team logos: downloaded on first launch to `Documents\League Office\logos`; change any team's logo on its page under Manage program
- Shortcuts: Ctrl+K search, 1–9 jump between sections, Ctrl+Enter runs the main action (sim week, advance), Alt+←/→ back and forward, F11 full screen, Ctrl+= / Ctrl+- zoom

Pushing changes under `desktop/` builds a new installer through GitHub Actions and attaches it to the `desktop-v<version>` release. Bump `version` in `package.json` for a new release.

Run locally: `npm install` then `npm start`.
