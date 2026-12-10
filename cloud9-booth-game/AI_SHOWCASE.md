# AI_SHOWCASE — how Skyline Draft Blitz was built

> Bonus track: **Best AI-Powered Workflow Story**.
> This is the write-up file in the repository. It is written to be true line by line; anything
> that had not happened when this file was committed is marked `FILL` instead of being written
> as if it had.

## 1. The build in one paragraph

Skyline Draft Blitz was built in a single working session by an AI agent pipeline directed by
Kang Shinhye: a planning agent read the hackathon rules and scoped the category, a build agent
wrote the seven script files and the stylesheet, and a verification agent deployed the folder and
played the game in a headless browser, checking for console errors between iterations. The human
role was not "prompt and hope": every design decision that a booth volunteer would feel — round
length, penalty size, when the ban layer arrives, what the share card says — was specified as a
requirement and re-checked against the live build.

## 2. The workflow, step by step

| Step | Who | What actually happened |
| --- | --- | --- |
| Rules pass | planning agent | Read the official rules twice (project requirements, submission requirements, judging criteria, prize table) and pulled out the constraints that change the build: original names/artwork only, no Riot content, repo must be public with a detectable licence, demo video under 3 minutes, methodology write-up, and a separate bonus link. |
| Concept | human + planning agent | Chose Category 3 (event mini game) because it rewards completeness over data pipelines. Concept: a 30-second draft where the player answers a coach call. |
| Spec | planning agent | Wrote the loop as a state machine before writing code: attract → play → result → share → board, with the call generator, the scoring table and the kiosk rules fixed up front. |
| Build | build agent | Seven files: `config`, `data`, `audio`, `board`, `ui`, `game`, `main`. No framework, so the whole game is readable in one sitting. |
| Failure pass | build agent | First render had a broken slot style rule (a stray token in a colour value) and a leaderboard that re-seeded itself after "clear". Both were found by reading the built files, not by hoping. |
| Verification | verification agent | Deployed to GitHub Pages, opened the live URL in a headless browser, played a full round start → pick → result → save → leaderboard, and read the console. |
| Packaging | build agent | README, methodology write-up, this file, MIT licence, and the JetBrains project scaffold. |

## 3. Where the AI workflow genuinely helped

- **Rules → requirements.** The rules page has seven distinct requirement blocks that a human
  skims. Turning them into a checklist first (licence, public repo, demo link, video length,
  methodology, bonus link, originality) is exactly the kind of clerical work an agent does better
  than a tired human at 1 a.m.
- **Keeping the game honest.** "Exactly one legal answer per call" is easy to say and easy to
  break when you generate distractors randomly. The generator builds the legal card first and
  fills the remaining slots from constrained pools; that ordering was proposed, implemented and
  then re-read against the failure case.
- **Polish that is boring to write.** Eleven synthesised sound cues, slot animations, the streak
  pitch that rises with the streak, the 45-second kiosk idle reset: none of it is clever, all of
  it is what makes a booth game feel finished, and it is exactly the work that gets skipped when
  a human is tired.

## 4. The JetBrains pass

`FILL` — this section is written from the real IDE session described in `JETBRAINS.md` §3.

**Before the session (state of the repo at commit):** the project was scaffolded as a JetBrains
project — `.idea/` module and code-style files, two `.run` configurations — but built through a
terminal agent, not inside an IDE. That distinction is stated plainly here because the bonus
track asks how the team used JetBrains tools, and the honest answer at this commit is: the
project was prepared for the IDE, and the IDE session was the next step.

**After the session, record here:**

- `FILL` — WebStorm version, and the time the project took to index.
- `FILL` — what `Code ▸ Inspect Code` reported (count by severity) and what was fixed.
- `FILL` — the one task handed to Junie / AI Assistant, the prompt, and what the diff changed.
- `FILL` — what the run configuration output showed on the first IDE run.
- `FILL` — the commit hash of the IDE commit that includes the refreshed `.idea/`.
- `FILL` — one thing the IDE caught that the terminal agent missed.

Delete this instruction block once the section is filled; a judge should read a story, not a
template.

## 5. What this workflow is not

- It is **not** "AI wrote everything". The concept, the constraints, the tone of the share card
  and the decision to keep the QR slot honest are human calls.
- It is **not** a claim that autonomous agents can ship a judged product unattended. The build
  only converged because a verification pass played the game and read its console after every
  change; without that loop, the first version would have shipped with a broken leaderboard.
- The sound, art and characters are original to this project — generated as code, not sampled
  from any game.
