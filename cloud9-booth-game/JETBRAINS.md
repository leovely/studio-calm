# JetBrains toolchain and reproducible setup

This file exists so that nothing about the JetBrains side of this project is implied rather than
stated. It describes (a) what is in the repository today, and (b) the exact IDE pass that
completes it.

## 1. What is committed today

| Path | What it is | Status |
| --- | --- | --- |
| `.idea/modules.xml`, `.idea/cloud9-booth-game.iml` | module definition for the game folder | scaffolded, then refreshed by WebStorm on first open |
| `.idea/misc.xml`, `.idea/vcs.xml` | project SDK / VCS mapping | scaffolded |
| `.idea/codeStyles/*` | 2-space JS, UTF-8, LF | scaffolded |
| `.run/Serve booth game.run.xml` | Shell Script run configuration (`python3 -m http.server 8080`) | scaffolded |
| `.run/Open booth game.run.xml` | opens the local build in the IDE browser | scaffolded |

**Honest note.** These files were generated as part of the repository scaffold so the project
opens as a proper JetBrains project out of the box. They are not evidence that an IDE session
already happened — the session described in section 3 is what produces the final, real workspace
state (indexing, inspections, run history) and that is the state to point a judge at.

## 2. Opening the project

1. Install **JetBrains Toolbox** (free) and **WebStorm** — the game is pure HTML/CSS/JS, so
   WebStorm is the right IDE; **Rider** is equally valid for the category since it opens a
   static web folder too.
2. `File ▸ Open…` → select the `cloud9-booth-game/` folder (not the parent repository).
3. WebStorm indexes the six scripts and refreshes `.idea/` with real workspace metadata.
4. Run ▸ **Serve booth game** → `http://localhost:8080`.
5. Optional: `Settings ▸ Languages & Frameworks ▸ JavaScript ▸ Code Quality Tools` → enable
   ESLint/JSHint if you want the inline inspection pass in the demo.

## 3. The IDE pass (what to record)

This is the part of the build that has to happen inside the IDE, so that the JetBrains claim is
true and visible in the submission. It takes about 15 minutes and needs no new code:

1. Open the project in WebStorm (or Rider).
2. `Code ▸ Inspect Code…` on the whole project → fix anything real the inspection raises
   (unused parameter, missing `===`, unreachable branch). Keep the "before/after" if the
   inspection found anything.
3. Use **Junie** (or the AI Assistant if you only have the All Products Pack code) for one
   concrete, small task, and let it show the diff — for example:
   - "Add `prefers-contrast` handling to the share card, keep the existing tokens."
   - "Extract the tier thresholds from `config.js` into a documented constant table."
   - "Write a unit-testable pure function for the call generator and cover it."
4. Run it from the IDE, play one round, take a screenshot of the run configuration output.
5. `Git ▸ Commit` from the IDE, and commit the refreshed `.idea/` folder.
6. Capture 3–4 screenshots (inspection results, Junie diff, run console, commit dialog) for the
   demo video and the bonus story.

Every claim in `AI_SHOWCASE.md` section 4 must be filled in from what actually happened in this
pass. Do not publish that section before it is done.

## 4. Why an IDE at all for a static game

- **Inspections** catch the two classes of bug that actually bit this build: a stale DOM
  reference after a re-render, and a CSS property typo that silently drops a rule.
- **Run configurations** replace "open a terminal and remember the port" with one button — which
  is how a non-engineer can drive the demo without a script.
- **Junie / AI Assistant** are useful for the mechanical parts (test scaffolding, refactors) and
  are visible in a diff, which is what a judge can actually evaluate.

## 5. Scope of JetBrains dependency

The shipped game has **no runtime dependency** on any JetBrains product. The IDE is the build
environment, not a library. That keeps the booth build portable — a judge can clone the repo and
run it without a licence.
