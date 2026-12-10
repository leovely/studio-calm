# Skyline Draft Blitz

**A 30-second drafting arcade game built to be played at a Cloud9 × JetBrains event booth.**
Tap the operative the coach calls, chain picks into a streak, fill five roster slots, and
put your initials on the booth leaderboard before the shot clock hits zero.

Live build: <https://leovely.github.io/studio-calm/cloud9-booth-game/>

Category 3 — Event Mini Game · Cloud9 × JetBrains: Sky's The Limit Hackathon 2026

![Skyline Draft Blitz attract screen](screenshots/01-attract.jpg)

| Play | Result | Booth board |
| --- | --- | --- |
| ![Late call with power threshold and banned role](screenshots/02-play-ban-call.jpg) | ![Result card](screenshots/03-result-legend.jpg) | ![Leaderboard](screenshots/04-leaderboard.jpg) |

More: [share card](screenshots/05-share-card.jpg) · [staff / kiosk menu](screenshots/06-staff-kiosk.jpg)

---

## 1. What it is

A booth game has one job: a stranger who has never seen it must understand it in three
seconds and be playing in five. Skyline Draft Blitz is built around a single readable rule.

1. A **coach call** appears: `ANCHOR`, then `ANCHOR · POWER 7+`, then `ANCHOR · POWER 7+ · BAN SCOUT`.
2. Three operative cards are on the table. Exactly one satisfies the call.
3. Tap it. The pick drops into your roster, the streak climbs, the clock keeps running.
4. Thirty seconds later you get a score, a tier, a rank and a share card.

Later calls stack constraints (a minimum power, a banned role that is always on the table),
and the decision window shrinks from 5.0 s to 2.4 s, so the difficulty curve happens inside a
single round instead of across levels nobody has time for at a booth.

### Scoring

| Event | Value |
| --- | --- |
| Correct pick | `(100 + up to 120 speed bonus) × streak multiplier` |
| Streak multiplier | `×1.0 → ×2.0`, +0.1 per consecutive pick, capped at 10 |
| Wrong pick | −2 seconds, streak reset |
| Call not answered in time | streak reset |
| Five picks fill the roster | +300 roster bonus |

Tiers: ROOKIE · CONTENDER (2,600) · ALL-STAR (4,600) · LEGEND (7,200).

---

## 2. Running the booth

Everything a volunteer needs is on the kiosk itself.

- **Attract mode.** The game opens on a looping attract screen with the booth top 3 and a
  `TAP TO PLAY` button. No menu, no settings, no scroll.
- **Staff menu** (gear icon, top right). *Reset for next player* returns the kiosk to the
  attract screen in one press and keeps the leaderboard. Sound, simulated scores and the idle
  timer can be toggled here too.
- **Keyboard** — `Space` start · `1 2 3` pick · `M` mute · `R` reset (handy on a laptop
  driving a booth screen).
- **Idle auto-reset.** Result, share and leaderboard screens fall back to attract after 45 s so
  a walk-away never locks the kiosk. It is disabled automatically if the visitor is typing initials.
- **Offline first.** No build step, no framework, no network calls, no audio files — every
  sound is synthesised with the Web Audio API. Copy the folder to a USB stick, open
  `index.html`, and the booth runs without wifi.
- **Responsive.** Phone, tablet, laptop and 16:9 booth TV (portrait and landscape), one-hand
  tapping, `touch-action: manipulation` so double-tap zoom never eats a pick.

### Leaderboard

Runs are stored in `localStorage` on the kiosk, top 10, initials only — no name entry, no
network, nothing that identifies a visitor. Six *sample* scores ship with the build so an empty
booth board does not look broken; they are tagged **SIM** in the UI and can be switched off in
the staff menu (`simulateRivals: false` in `js/config.js`).

---

## 3. Repository layout

```
cloud9-booth-game/
├── index.html              all five screens (attract, play, result, share, board)
├── styles.css              design system, animation, responsive layout
├── js/
│   ├── config.js           every tuning value: round length, scoring, tiers, kiosk
│   ├── data.js             original roles + 15 operatives + SVG emblems
│   ├── audio.js            Web Audio synthesiser (11 cues, mute persisted)
│   ├── board.js            localStorage leaderboard, ranking, SIM entries
│   ├── ui.js               DOM rendering, screens, fx, share card, QR slot
│   ├── game.js             round state machine, call generator, scoring, timer
│   └── main.js             booth wiring: attract loop, staff menu, keys, idle reset
├── METHODOLOGY.md          approach write-up (hackathon submission requirement)
├── AI_SHOWCASE.md          AI / JetBrains workflow write-up (bonus track)
├── JETBRAINS.md            JetBrains toolchain notes and reproducible setup
├── .idea/, .run/           WebStorm / JetBrains project scaffolding
└── LICENSE                 MIT
```

No bundler, no package.json, no dependencies: six classic `<script>` files and one stylesheet.
That is deliberate — a booth has to start instantly on hardware nobody tested.

## 4. Run it locally

```bash
cd cloud9-booth-game
python3 -m http.server 8080     # or: npx serve .
# open http://localhost:8080
```

`index.html` also works straight from the filesystem (double-click), because the game uses
classic scripts rather than ES modules.

## 5. Design and content notes

- **All characters, role names and emblems are original** (15 operatives, 5 roles, inline SVG).
  The game contains no Riot Games names, artwork, audio or other assets, and no trademarked
  team logos; it is an esports-flavoured drafting game with its own fictional league.
- Colour, type and motion are built to stay readable on a bright show floor: 4.5:1+ contrast,
  no thin strokes, large tap targets (cards are the buttons), `prefers-reduced-motion` respected.
- Accessibility: real `<button>` cards, visible focus rings, `aria-live` status toast,
  keyboard play, `aria-pressed` on the sound toggle.

## 6. JetBrains and AI workflow

- `JETBRAINS.md` describes how the project is opened, run and inspected in the JetBrains
  toolchain, and exactly which parts of the repo are real IDE artefacts versus generated
  scaffolding. No claim of IDE use is made for work that did not happen in an IDE.
- `AI_SHOWCASE.md` is the bonus-track write-up: the multi-agent build pipeline, what it got
  wrong, and how the project was reviewed.

## License

MIT — see [LICENSE](LICENSE).
