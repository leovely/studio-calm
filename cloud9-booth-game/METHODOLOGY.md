# Methodology — how Skyline Draft Blitz solves the Category 3 brief

**Brief.** "Use a JetBrains tool (Rider recommended) to build a mini game playable at a Cloud9
booth or event. Any data may be used."

**Answer.** A 30-second drafting game that produces a score, a rank and a share card in less
time than it takes to explain it.

## 1. What the category actually asks for

A booth mini game is not judged by a hall of fame of features. It is judged by throughput and
by whether a stranger plays it without a staff member speaking. Three constraints fall out of
that, and they shaped every decision:

1. **Readability in three seconds.** A visitor walking past must understand the rule from the
   attract screen plus one call banner.
2. **A complete loop in 30 seconds.** Queue pressure at a booth is real; a two-minute tutorial
   kills the queue. The round has to end while the player still wants one more.
3. **Reset cost near zero.** The kiosk must be ready for the next visitor in one press, with no
   state that a volunteer can break.

## 2. Design decisions and why

**One rule, three layers.** The call is always "pick the operative that satisfies the coach".
That single rule is constant; difficulty enters through the call itself — role only → role +
minimum power → role + power + a banned role that is always on the table. No new screens, no
new vocabulary, no tutorial. The player learns the second and third layers by being punished
once, which is the fastest teaching mechanism in arcade design.

**Exactly one legal answer, always.** The call generator builds a legal card first, then adds a
same-role card that is deliberately too weak and a third card from another role (or the banned
role at level three). Random selection happens inside those slots, so no call can be ambiguous
and no call can be impossible. Ambiguity is where booth games lose visitors: a wrong answer that
was actually right reads as a broken game.

**Time as the only enemy.** There is no life bar and no fail state — you cannot "lose" the game,
you only run out of clock. Lower stakes means faster restarts, and the 2-second wrong-pick
penalty keeps the pressure without ever ending a run early.

**The roster is the reward.** Five picks fill five slots; filling the row pays a +300 bonus and
resets the row. This gives a short-horizon goal inside the 30-second round, and it turns the
share card into a record of what the player drafted rather than a bare number.

**Sound is synthesised, not shipped.** Eleven cues are generated with the Web Audio API
(pick blip, streak pitch that rises with the streak, miss buzz, roster arpeggio, final-five
ticks, end fanfare). No audio files means no licences to clear, no loading, and no silent booth
when the wifi dies. The mute state persists so a venue that bans noise stays playable.

**Offline by construction.** Six classic scripts, one stylesheet, zero network requests. The
folder runs from a USB stick or a static host. For hardware nobody has tested, "no dependencies"
is a feature, not a shortcut.

## 3. What is measured

| Signal | Where it lives | Why it matters at a booth |
| --- | --- | --- |
| Score, accuracy, best streak | result screen | gives the volunteer something to say out loud |
| Rank vs the local board | result screen | creates the "one more run" impulse |
| Tier | result + share card | the thing a visitor screenshots |
| SIM booth feed | leaderboard | keeps an empty board from looking broken |

The leaderboard is local-only and initial-only on purpose: at a public booth, collecting names
or emails is a privacy cost the game does not need to pay.

## 4. Deliberate limitations

- **Single kiosk leaderboard.** No shared server board — that would need a backend and a privacy
  story, and it would break the offline requirement. A shared board is the obvious v2.
- **The share card's QR area is a labelled slot**, not a live code; it is wired to your booth URL
  in `js/config.js`. Shipping a fake scannable code would be worse than an honest placeholder.
- **No localisation yet.** The rule is icon + two words, so it survives translation, but the copy
  is English-only for judging.
- **Simulated rival scores** are demo scaffolding, tagged SIM, and can be switched off.

## 5. How the tool solves the category problem

The category rewards a game that a booth can hand to hundreds of strangers. Skyline Draft Blitz
keeps the rule constant, guarantees a single correct answer, ends every run in 30 seconds, resets
in one press, runs offline on any screen, and hands each player a shareable card — which is
exactly the loop a Cloud9 booth needs to keep a queue moving while it builds an audience.
