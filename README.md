# Neon Dash 🏃‍♂️⚡

A fast, neon-styled **endless runner** built with plain HTML5 Canvas + JavaScript.
No frameworks, no build step, no install — just open it in any mobile or desktop browser.

## Play

- **Local:** open `index.html` in a browser, or serve the folder:
  ```bash
  python3 -m http.server 8000
  # then visit http://localhost:8000 on your phone or desktop
  ```
- **Mobile:** tap anywhere to jump. Tap again in mid-air for a **double jump**, and once more for a **triple jump**.
- **Desktop:** click, or press `Space` / `↑` / `W`.

## Goal

Run as far as you can. Dodge the red **spikes** and pink **bars**, and grab the
golden **gems** along the way. Grab floating power-ups — a 🛡️ **shield** to
survive one hit, a 🧲 **magnet** to vacuum up gems, or a ⏱️ **slow-mo** to ease
through tight spots. The longer you survive, the faster it gets, and the world
shifts through new color themes. Your best score is saved locally on your device.

## Features

- Smooth, frame-rate-independent physics with gravity + triple jump
- Procedurally spawned obstacles and collectible gem arcs
- **Three power-ups**, each with its own aura, icon, and expiry warning:
  - 🛡️ **Shield** (green) — absorbs one hit
  - 🧲 **Magnet** (yellow) — pulls nearby gems toward you
  - ⏱️ **Slow-mo** (blue) — slows the world so obstacles are easier to read
- **Dynamic theme shifts** — the sky, hills, and neon accents smoothly cycle
  through five color palettes as your score climbs
- **Gem shop with unlockable skins** — gems banked across runs are spent on six
  player skins (including an animated rainbow), with your choice saved
- **Pause button** and a pause menu (resume / quit to menu)
- **Haptic feedback** on supported phones (jump-free events: crashes, pickups)
- **Scan-to-play QR code** on the start screen that encodes the live page URL —
  open it on desktop, scan with your phone, and play instantly
- **Synthesized sound effects** (WebAudio — no audio files) with a mute toggle
- **Installable PWA** with offline support — add to your home screen and play
  without a connection
- Progressive difficulty (speed ramps up, gaps tighten — but stay fair)
- Parallax starfield, scrolling neon grid, particle bursts, and screen shake
- Responsive full-screen canvas (HiDPI aware) tuned for portrait phones
- Persistent high score via `localStorage`

## Step C: on the beat, a new course every day

**Beat sync.** Every hazard pattern now starts on a beat of the generated
music. `patterns.js` has a beat clock that matches `music.js` (one beat per
kick, the tempo from `tempoFor(speed)`, changes only at bar starts). In the
real game loop it locks to the music's scheduled kicks via `music.clock()`.
When a pattern spawns, `beatPlace()` takes the closest legal position (never
nearer than `MIN_GAP` = 0.35 s after the previous pattern). It then moves the
pattern out to the first beat on which the pattern's first item reaches the
player, using the current speed, the ramp and the speed cap. On average the
pacing stays as before (tested to within a quarter beat). Without audio
(muted, blocked, or the scheduler has stalled) the game runs its own clock at
the same tempo.

**Daily Dash.** The 📅 DAILY DASH button under PLAY plays the course for the
current UTC date. Everyone gets the same chunk sequence and gaps:
`NeonEngine.dailySeed("YYYY-MM-DD")` (FNV-1a plus murmur3 finaliser) feeds
`NeonPatterns.dailyCourse()`. Tiers follow a fixed nominal timeline, not the
score, so the course is the same at any frame rate.

- Today's best and tries are stored under `neondash.daily` through the save
  layer: localStorage on the web, the SDK data module on CrazyGames. They are
  separate from the endless best.
- Boosts aren't used on the shared course.
- The game over shows a canvas-drawn result card: date, score, best, try,
  gems, patterns cleared, and one tile per pattern coloured by tier.
- On the web and app build, "Copy result" shares or copies a text version
  plus the game URL. Portal builds remove that button, and their URLs are
  blank, so they keep zero outgoing links or share surfaces.
- No accounts, no server, no player counts or rankings.

**Instant retry.** After a crash, Space / ↑ / W / Enter / R or a tap anywhere
on the game-over screen (not on a button) starts the next run straight away,
with no menu.

- A 350 ms guard stops a panicked jump from skipping the screen.
- Input is ignored while an ad is showing.
- The every-3rd-replay interstitial, the no-break-after-a-rewarded-ad rule and
  the 3-minute revive-offer cap are unchanged; the retry goes through the same
  `replay()` path as PLAY AGAIN.
- Crash to running again is under 1 s, and press to running is under 100 ms in
  the e2e test.

**Known limits (honest):**

- If slow-mo starts or ends while a pattern is already on screen, that pattern
  can land slightly off the beat.
- The 1 s retry excludes the scheduled every-3rd-replay interstitial, which
  plays first.
- In Daily, gems and power-ups come from a date-seeded stream, but their exact
  timing can vary a little between players.

**Tests:** `tests/unit/stepc.test.mjs` covers:

- UTC dates and seeds, including 7 machine time zones;
- course determinism;
- the beat grid against the music;
- beat placement, plus in-play alignment under 3 ms in a simulation of the
  spawner;
- solver clearability of beat-placed patterns at 420/760/1100 px/s, normal and
  slow-mo, desktop and phone.

`npm run test:stepc` (`ND_FULL=1`) runs every ordered pair. The browser tests
in `tests/e2e/stepc.spec.js` cover in-game beat alignment, Daily determinism,
best and tries, the card, share, retry latency, the ad flow and the Daily
layouts.

## Install as an app

When served over HTTPS (or `localhost`), your browser will offer **"Add to
Home Screen"** / **"Install"**. Once installed, Neon Dash launches fullscreen
and works offline thanks to the service worker (`sw.js`).

## Project structure

| File | Purpose |
|------|---------|
| `index.html` | Markup, HUD, and start / game-over overlays |
| `style.css`  | Neon theme, responsive layout, safe-area handling |
| `game.js`    | Game loop, physics, spawning, collision, rendering, shop, QR |
| `qrcode.js`  | Vendored QR encoder ([qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator), MIT) |
| `manifest.json` / `sw.js` / `icon.svg` | PWA manifest, offline service worker, app icon |

## Tuning

Most of the feel lives in the constants near the top of `game.js`
(`GRAVITY`, `JUMP_VELOCITY`, `START_SPEED`, `MAX_SPEED`, `SPEED_RAMP`).
Adjust those to change difficulty and game feel.
