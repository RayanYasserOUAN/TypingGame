# Ratashooter — Typing Game

An original, dependency-free browser recreation of Ratatype's **Ratashooter** typing game. Words drift toward your hero — type them before they arrive, chain perfect words for a streak bonus, and unleash a blast wave when the meter fills.

Built with plain HTML, CSS, and JavaScript. No build step, no frameworks, no external assets beyond an optional Google Font.

**Live:** https://typinggame-indol-alpha.vercel.app/

## Play

Open `index.html` in a browser, or serve the folder locally:

```bash
python -m http.server 8765
# http://localhost:8765
```

## How to play

- **Type a word's first letter** to lock onto it, then finish the word. Shots fire on every correct key.
- **Normal words:** +1 per letter, +10 for a perfect word.
- **Gold `4× POINTS` words:** +4 per letter, +40 for a perfect word.
- **Accuracy streak:** every perfect word adds to the streak; any wrong key while typing resets it. Your best streak earns a bonus at the end — +10 per word.
- **Blast wave:** correct keys and perfect words charge the meter to 100. Press **Enter** or tap the Blast button to clear words in the lower 60% of the field. Blasts give no points and don't break your streak.
- **Conveyor & stacking:** the whole level is queued up front. One word is released every 2.2 seconds on level 1, speeding up to every 1.3 seconds on level 12. Words take 21 seconds on level 1 and 13.5 seconds on level 12 to fall, so several words stack in flight at once.
- **Fast & bonus words:** higher levels contain pre-rolled fast words that fall roughly 2× faster and gold bonus words worth 4× points.
- **Levels:** 12 levels, from 8 to 18 words. Clear level 12 to win, then continue into Endless mode if you dare — Endless mode tightens release and fall timing further.
- **Game over:** a single word reaching your hero ends the run.
- **Controls:** `Esc` pauses/resumes, `Enter` fires the blast once charged. Keys that don't start any word are ignored, and `Space` does nothing.

## Difficulty modes

| Mode | Word fall | Release pace | Stack shape |
| --- | --- | --- | --- |
| Easy | 30% slower | 35% slower conveyor | Gentle and deep |
| Classic | Original pacing | Original 2.2→1.3s conveyor | Deep 8–10 word stack |
| Expert | 15% faster | 20% tighter conveyor | Faster, harder stack |
| Insane | 30% faster | 38% tighter conveyor | Rapid stack |

Fast words inside later levels fall roughly 2× faster but have no special visual marker.

## Features

- Three original heroes (Mochi, Mint, Berry) and four difficulty modes (Easy, Classic, Expert, Insane)
- 636 level words (53 per level) plus 100 bonus words — every word is unique across the bank, and words don't repeat within a run until the pool is exhausted
- Original-style conveyor spawner: one queued word released at a time, creating a deep in-flight stack
- Word-by-word aiming beam, shots, particles, blast wave, countdown, level banners, and pause overlay
- Procedural Web Audio sound effects (no audio files) with persisted mute toggle
- Results screen with speed, accuracy, best streak, personal records, and Endless mode after winning
- Responsive layout for desktop and mobile, with a hidden input to support on-screen keyboards
- Keyboard-accessible controls, live status announcements, and reduced-motion support

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Screens, HUD, inline SVG heroes and icons |
| `styles.css` | Layout, theming, animations, responsive rules |
| `game.js` | Game loop, input, scoring, levels, effects, persistence |
| `words.js` | Level word lists and bonus words |
| `audio.js` | Synthesized Web Audio sound effects |

## Notes

- Fonts: Manrope and Source Code Pro are loaded from Google Fonts for the intended look; the game falls back to system fonts offline.
- All artwork, sound, code, and word data in this repository were created for this project. It is not affiliated with Ratatype.
- Ready to host as a static site on GitHub Pages, Vercel, Netlify, or any web server.
