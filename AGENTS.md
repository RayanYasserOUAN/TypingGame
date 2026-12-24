# Repository guidance

## Run and verify

- This is a dependency-free static browser app. There is no `package.json`, build, test runner, linter, or generated output.
- Serve the repo root for browser testing; opening `index.html` via `file://` is also supported, but HTTP is the safer check for audio/autoplay and fonts:
  `python -m http.server 8799 --bind 127.0.0.1 --directory C:\Users\ouano\Desktop\typinggame`
  then open `http://127.0.0.1:8799/`.
- Syntax-check JavaScript directly:
  `node --check game.js`
  `node --check audio.js`
  `node --check words.js`
- Before shipping, verify at least: desktop plus 390px/360px viewports, one perfect word, one wrong key, pause/resume, blast readiness, one level transition, and the win/Endless/game-over flow.

## Architecture and load order

- `index.html` is the only HTML entrypoint. It owns the intro, playfield, HUD, pause, and results screens and inline SVG artwork.
- Scripts load in this exact order and must remain in this order:
  `words.js` -> `audio.js` -> `game.js`.
  `game.js` assumes `window.SHOOTER_WORDS` and `window.ShooterAudio` are already present.
- `game.js` owns the requestAnimationFrame loop, conveyor spawner, scoring, pause, blast, level, and Endless state. `styles.css` owns all visual/animation behavior.
- `words.js` is browser global data (`window.SHOOTER_WORDS`), not a module. Keep the level lists and bonus list lowercase ASCII; levels have 53 unique words with no cross-level or bonus overlap, and the bonus pool has 100 unique words.
- `audio.js` is browser-only Web Audio and must keep its no-dependency/fail-silent behavior.

## High-risk behavior

- Preserve the conveyor model: one queued word is released at a fixed level cadence, not simultaneous bursts. Level 1 releases about every 2.2 seconds and level 12 about every 1.3 seconds.
- One word reaching the hero ends the run. Blast kills award no points and do not reset the accuracy streak.
- Unmatched letters do not punish the player; wrong letters count only while an active word is locked. Backspace does not release or reset the active word unless code explicitly adds that behavior.
- The hidden `#typeCapture` input is intentional for mobile keyboard support. When changing input handling, preserve desktop `keydown`, mobile `input`, Escape pause, and Enter blast paths.
- `localStorage` keys are `ratashooter.prefs.v1`, `ratashooter.stats.v1`, and `shooter.muted`. Keep reads/writes guarded for privacy/file mode failures.

## Deployment and repository

- Push `main` to `RayanYasserOUAN/TypingGame` for GitHub; Vercel auto-deploys the linked `typinggame` project.
- `.vercel/` and `.env*` are intentionally ignored/local only. Do not commit `.vercel/project.json` or OIDC credentials.
- Vercel project: `ouanoughiyasserrayan-5784s-projects/typinggame`. Production alias currently: `https://typinggame-indol-alpha.vercel.app/`.
- For a manual production deploy use `vercel --prod --yes` from the repository root after the project is linked.
