/* Skyline Draft Blitz — original game data.
 * All characters, roles and emblems below are invented for this project.
 * No Riot Games names, art or assets are used anywhere in the game. */
window.DraftBlitz = window.DraftBlitz || {};
(function (DB) {
  'use strict';

  /* Role emblems: tiny inline SVGs drawn for this project. */
  var EMBLEMS = {
    anchor: '<path d="M12 2 21 6v6c0 5-4 8.4-9 10-5-1.6-9-5-9-10V6l9-4Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8.5 11.5 12 9l3.5 2.5V16H8.5v-4.5Z" fill="currentColor" opacity=".55"/>',
    sniper: '<circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 1.5v5M12 17.5v5M1.5 12h5M17.5 12h5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    scout: '<path d="M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6-10-6-10-6Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/>',
    medic: '<rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 7.5v9M7.5 12h9" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
    striker: '<path d="M13 2 4.5 13.5H11l-1 8.5 8.5-11.5H12l1-8.5Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>'
  };

  DB.data = {
    roles: {
      anchor:  { id: 'anchor',  name: 'ANCHOR',  color: '#4f8cff', blurb: 'Holds the ground' },
      sniper:  { id: 'sniper',  name: 'SNIPER',  color: '#ff4d8d', blurb: 'Long-range pressure' },
      scout:   { id: 'scout',   name: 'SCOUT',   color: '#3ee88b', blurb: 'Reads the map' },
      medic:   { id: 'medic',   name: 'MEDIC',   color: '#35e0ff', blurb: 'Keeps the team up' },
      striker: { id: 'striker', name: 'STRIKER', color: '#ffb347', blurb: 'Opens the site' }
    },
    roleOrder: ['anchor', 'sniper', 'scout', 'medic', 'striker'],

    /* 15 operatives: every role has a 5 / 7 / 9 power card, which keeps every
     * coach call solvable once power thresholds arrive. */
    operatives: [
      { id: 'kade',    name: 'Bastion Kade',  call: 'Frontline wall',   role: 'anchor',  power: 9 },
      { id: 'halvard', name: 'Rook Halvard',  call: 'Site holder',      role: 'anchor',  power: 7 },
      { id: 'sena',    name: 'Bramble Sena',  call: 'Rookie wall',      role: 'anchor',  power: 5 },

      { id: 'vesper',  name: 'Vesper Okafor', call: 'One-shot artist',  role: 'sniper',  power: 9 },
      { id: 'rin',     name: 'Longshot Rin',  call: 'Angle hunter',     role: 'sniper',  power: 7 },
      { id: 'quill',   name: 'Aerie Quill',   call: 'Cold barrel',      role: 'sniper',  power: 5 },

      { id: 'mbeki',   name: 'Slider Mbeki',  call: 'Fast rotations',   role: 'scout',   power: 9 },
      { id: 'tanaka',  name: 'Wisp Tanaka',   call: 'Silent entry',     role: 'scout',   power: 7 },
      { id: 'aro',     name: 'Ghostline Aro', call: 'Deep flank',       role: 'scout',   power: 5 },

      { id: 'aiko',    name: 'Vital Aiko',    call: 'Clutch healer',    role: 'medic',   power: 9 },
      { id: 'duarte',  name: 'Sol Duarte',    call: 'Steady hands',     role: 'medic',   power: 7 },
      { id: 'nkem',    name: 'Patchy Nkem',   call: 'Bench support',    role: 'medic',   power: 5 },

      { id: 'ortega',  name: 'Blaze Ortega',  call: 'Site breaker',     role: 'striker', power: 9 },
      { id: 'lu',      name: 'Kinetic Lu',    call: 'First contact',    role: 'striker', power: 7 },
      { id: 'vale',    name: 'Hotshot Vale',  call: 'Raw aim',          role: 'striker', power: 5 }
    ],

    emblem: function (role) {
      return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (EMBLEMS[role] || '') + '</svg>';
    }
  };
})(window.DraftBlitz);
