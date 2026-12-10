/* Skyline Draft Blitz — tuning knobs.
 * Everything a booth operator might want to change lives here. */
window.DraftBlitz = window.DraftBlitz || {};
(function (DB) {
  'use strict';

  DB.config = {
    version: '1.0.0',

    /* Round */
    roundSeconds: 30,
    lineupSize: 5,
    rosterBonus: 300,
    wrongPenaltySeconds: 2,

    /* Decision window per call (seconds) — shrinks as the round goes on */
    decision: { start: 5.0, min: 2.4, shrinkPerCall: 0.16 },

    /* Difficulty steps: which call gets a power threshold / banned role */
    levelSteps: { thresholdFrom: 4, banFrom: 8 },

    /* Scoring */
    score: { base: 100, speedMax: 120, comboStep: 0.1, comboCap: 10 },

    /* Tier thresholds (calibrated with a 30 s playtest bot, see README) */
    tiers: [
      { name: 'ROOKIE',    min: 0,    line: 'The coach wants a word.' },
      { name: 'CONTENDER', min: 2200, line: 'Good eye. The roster is starting to look real.' },
      { name: 'ALL-STAR',  min: 4500, line: 'That is a scout’s draft board right there.' },
      { name: 'LEGEND',    min: 7500, line: 'Clean sweep. The booth is going to remember that.' }
    ],

    /* Kiosk behaviour */
    idleResetSeconds: 45,      // result / share / board -> attract
    simulateRivals: true,      // demo-only "live booth" scores, clearly tagged SIM
    rivalEvery: [70, 140],     // seconds between simulated entries

    /* Share card */
    share: {
      url: 'https://leovely.github.io/studio-calm/cloud9-booth-game/',
      hashtag: '#SkylineDraftBlitz'
    },

    storageKey: 'skyline.draftblitz.v1'
  };
})(window.DraftBlitz);
