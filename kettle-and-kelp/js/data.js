/* Kettle & Kelp — game data: ingredients, recipes, guests, days.
   Flavour space: x = warmth (-1 cool … +1 warm), y = sweetness (-1 savoury … +1 sweet) */
(function (root) {
  'use strict';

  const INGREDIENTS = [
    { id: 'salt',      name: 'Salt Crystal',  short: 'Salt',    x: 0.00, y: -0.95, cost: 0,  day: 1, color: '#e9f2f7', accent: '#9fc3d4', note: 'the sea, distilled' },
    { id: 'kelp',      name: 'Sea Kelp',      short: 'Kelp',    x: -0.25, y: -0.70, cost: 0, day: 1, color: '#5f8f5b', accent: '#2f5a3a', note: 'green, briny, honest' },
    { id: 'ginger',    name: 'Sunroot',       short: 'Ginger',  x: 0.85, y: -0.15, cost: 0, day: 1, color: '#e2a14a', accent: '#b9652b', note: 'a warm argument' },
    { id: 'moonpetal', name: 'Moonpetal',     short: 'Petal',   x: -0.45, y: 0.60, cost: 0,  day: 1, color: '#c9c2ef', accent: '#8d84c4', note: 'blooms after dusk' },
    { id: 'honey',     name: 'Honey Drop',    short: 'Honey',   x: 0.15, y: 0.90, cost: 0,  day: 1, color: '#f0b83f', accent: '#c07a17', note: 'sticky sunlight' },
    { id: 'citrus',    name: 'Citrus Peel',   short: 'Citrus',  x: -0.80, y: 0.10, cost: 0,  day: 1, color: '#f2cf4e', accent: '#9fae3c', note: 'a cold spark' },
    { id: 'barley',    name: 'Toasted Barley', short: 'Barley', x: 0.45, y: -0.45, cost: 40, day: 2, color: '#c08b57', accent: '#7d5230', note: 'toast and patience' },
    { id: 'milk',      name: 'Foam Milk',     short: 'Milk',    x: 0.00, y: 0.35, cost: 40,  day: 3, color: '#f6f1e4', accent: '#c9c2b2', note: 'soft as a wave' },
    { id: 'berry',     name: 'Rock Berry',    short: 'Berry',   x: 0.40, y: 0.62, cost: 55,  day: 4, color: '#d4586b', accent: '#8e2f45', note: 'tart little jewel' },
    { id: 'smoke',     name: 'Smoked Pepper', short: 'Smoke',   x: 0.55, y: -0.80, cost: 65, day: 5, color: '#7d4a3a', accent: '#4a2620', note: 'a driftwood fire' },
    { id: 'amber',     name: 'Amber Sugar',   short: 'Amber',   x: 0.75, y: 0.45, cost: 75,  day: 7, color: '#d9862f', accent: '#8a4a12', note: 'deep, burnt gold' },
    { id: 'mushroom',  name: 'Deep Mushroom', short: 'Mush',    x: -0.65, y: -0.50, cost: 90, day: 9, color: '#8d7f9c', accent: '#4f4560', note: 'grown in the dark' }
  ];

  /* A recipe is an exact set of ingredients (order does not matter). */
  const RECIPES = [
    { name: 'Brine Broth',        set: ['salt', 'kelp'],                    line: 'The house cup: nothing to hide behind.' },
    { name: "Fisherman's Grog",   set: ['salt', 'ginger'],                  line: 'Burns going down, warms going out.' },
    { name: 'Salt-Caramel Tide',  set: ['salt', 'honey'],                   line: 'Sweet with a shoreline underneath.' },
    { name: 'Tidepool Bloom',     set: ['kelp', 'moonpetal'],               line: 'Green tea with a moon in it.' },
    { name: 'Kelp Cooler',        set: ['kelp', 'citrus'],                  line: 'Cold water with opinions.' },
    { name: 'Sun-Gold Tea',       set: ['ginger', 'honey'],                 line: 'What a good afternoon tastes like.' },
    { name: 'Harbour Chill',      set: ['ginger', 'citrus'],                line: 'Warm at the front, cold at the back.' },
    { name: 'Moonlight Nectar',   set: ['moonpetal', 'honey'],              line: 'Sticky, silver, very late.' },
    { name: 'Cloud Custard',      set: ['honey', 'milk'],                   line: 'A hug in a small cup.' },
    { name: 'Rockpool Fizz',      set: ['citrus', 'berry'],                 line: 'Tart enough to wake a barnacle.' },
    { name: 'Malted Fog',         set: ['barley', 'milk'],                  line: 'Breakfast for a lighthouse keeper.' },
    { name: 'Smokehouse Malt',    set: ['barley', 'smoke'],                 line: 'Tastes like a chimney at dusk.' },
    { name: 'Low Tide Cup',       set: ['kelp', 'salt', 'citrus'],          line: 'The rockpools at four in the afternoon.' },
    { name: 'Ember Berry',        set: ['ginger', 'berry', 'honey'],        line: 'Sweet, then a small fire.' },
    { name: "Dreamer's Cream",    set: ['moonpetal', 'berry', 'milk'],      line: 'Drink it and forget the time.' },
    { name: 'Peat & Ember',       set: ['smoke', 'amber', 'milk'],          line: 'Smoke, gold, and something soft.' },
    { name: 'Deepwater Umami',    set: ['kelp', 'salt', 'mushroom'],        line: 'Dark water, deep flavour.' },
    { name: 'Harbour Sunrise',    set: ['ginger', 'citrus', 'honey'],       line: 'The morning shift in a cup.' },
    { name: 'Old Whelk',          set: ['barley', 'kelp', 'salt'],          line: 'What Winifred orders. Always.' },
    { name: 'Starfall',           set: ['moonpetal', 'honey', 'berry'],     line: 'A little too much, on purpose.' }
  ];

  const GUESTS = [
    { id: 'crab', name: 'Pip', role: 'hermit crab', patience: 0.78, pay: 1.0, size: 'any', maxPick: 4,
      greet: ['Pip clicks in, sideways and in a hurry.', 'Pip is already tapping the counter.'],
      perfect: ['Pip nearly drops the cup. "That\'s the one."', '"Yes. Yes. That." Pip nods so hard the shell rattles.'],
      ok: ['Pip drinks it in two gulps and shrugs, satisfied.'],
      bad: ['Pip makes a face and pays anyway, politely.'],
      left: ['Pip gives up and scuttles off.'] },
    { id: 'seahorse', name: 'Nessa', role: 'seahorse', patience: 1.35, pay: 1.25, size: 'any', maxPick: 4,
      greet: ['Nessa drifts in on the current, hair everywhere.', 'Nessa hums as she settles at the counter.'],
      perfect: ['Nessa closes her eyes. "Oh, that is exactly it."'],
      ok: ['"Lovely," Nessa says, and means it well enough.'],
      bad: ['Nessa sips, smiles, and does not finish it.'],
      left: ['Nessa is called back by the tide.'] },
    { id: 'otter', name: 'Ollie', role: 'river otter', patience: 1.1, pay: 1.15, size: 'large', maxPick: 4,
      greet: ['Ollie hauls himself up, dripping. "Big one, please."'],
      perfect: ['Ollie holds the cup up to the lantern and beams.'],
      ok: ['Ollie drinks it all, which is his review.'],
      bad: ['Ollie drinks it anyway. Ollie drinks everything.'],
      left: ['Ollie falls asleep and floats away.'] },
    { id: 'jelly', name: 'Miso', role: 'moon jelly', patience: 1.2, pay: 1.05, size: 'small', maxPick: 2,
      greet: ['Miso pulses softly. "Only two things, please. I am easily confused."'],
      perfect: ['Miso glows a little brighter.'],
      ok: ['Miso wobbles, content.'],
      bad: ['Miso goes slightly grey, then pretends not to.'],
      left: ['Miso drifts off mid-thought.'] },
    { id: 'eel', name: 'Grumble', role: 'moray eel', patience: 0.85, pay: 1.1, size: 'any', maxPick: 4,
      greet: ['Grumble slides up, jaw first. "Something dark. Something warm. Do not get clever."'],
      perfect: ['"...hm," says Grumble, which from Grumble is a standing ovation.'],
      ok: ['Grumble grunts.'],
      bad: ['"This is a puddle," Grumble says.'],
      left: ['Grumble leaves without a word, which is normal.'] },
    { id: 'starfish', name: 'Star', role: 'little starfish', patience: 1.5, pay: 1.0, size: 'small', maxPick: 4,
      greet: ['Star is very small and very sure: "Sweet. Really sweet."'],
      perfect: ['Star spins on one arm.'],
      ok: ['Star claps two arms together.'],
      bad: ['Star politely leaves half of it.'],
      left: ['Star is slowly carried off by a wave.'] },
    { id: 'whelk', name: 'Winifred', role: 'old whelk', patience: 2.0, pay: 1.4, size: 'medium', maxPick: 4,
      greet: ['Winifred takes a long time to arrive, and a longer time to sit.', '"Same as always, dear, if you have it."'],
      perfect: ['Winifred pats the counter. "That is what I came for."'],
      ok: ['Winifred nods slowly. "Good enough for an old shell."'],
      bad: ['Winifred drinks it. Winifred has seen worse.'],
      left: ['Winifred tuts, and takes her time leaving.'] },
    { id: 'puffer', name: 'Bubbles', role: 'pufferfish', patience: 0.62, pay: 1.35, size: 'any', maxPick: 4,
      greet: ['Bubbles arrives in a panic. "Quickquickquick."'],
      perfect: ['Bubbles puffs up in delight, then deflates. "Perfect."'],
      ok: ['Bubbles drinks and calms down a bit.'],
      bad: ['Bubbles takes one sip and looks personally betrayed.'],
      left: ['Bubbles leaves, still panicking.'] }
  ];

  /* Devpost-free day plan: guest count and target precision tighten as the season runs. */
  const DAYS = [
    { guests: 5,  patience: 1.00, jitter: 0.060, label: 'First light' },
    { guests: 6,  patience: 0.96, jitter: 0.056, label: 'Low tide' },
    { guests: 6,  patience: 0.93, jitter: 0.052, label: 'A grey morning' },
    { guests: 7,  patience: 0.90, jitter: 0.048, label: 'Wind from the west' },
    { guests: 7,  patience: 0.86, jitter: 0.045, label: 'The harbour fills' },
    { guests: 8,  patience: 0.83, jitter: 0.042, label: 'Long afternoon' },
    { guests: 8,  patience: 0.80, jitter: 0.039, label: 'Gulls everywhere' },
    { guests: 9,  patience: 0.78, jitter: 0.036, label: 'Rain on the tin roof' },
    { guests: 9,  patience: 0.75, jitter: 0.033, label: 'Festival night' },
    { guests: 10, patience: 0.72, jitter: 0.030, label: 'The last ferry' },
    { guests: 10, patience: 0.70, jitter: 0.028, label: 'Cold snap' },
    { guests: 12, patience: 0.68, jitter: 0.026, label: 'Season\'s end' }
  ];

  const UPGRADES = [
    { id: 'shelf',   name: 'Second stove',    cost: 120, desc: '+1 waiting guest', max: 1 },
    { id: 'stool',   name: 'A soft stool',    cost: 90,  desc: 'guests wait 20% longer',                 max: 2 },
    { id: 'kettle',  name: 'Heavier kettle',  cost: 110, desc: 'slower steep meter',      max: 2 },
    { id: 'ledger',  name: 'The old ledger',  cost: 140, desc: 'named recipes +2 K',     max: 1 }
  ];

  const SIZES = {
    small:  { label: 'small cup',  base: 7,  radius: 0.34 },
    medium: { label: 'house cup',  base: 11, radius: 0.42 },
    large:  { label: 'big mug',    base: 16, radius: 0.50 }
  };

  root.KGData = { INGREDIENTS, RECIPES, GUESTS, DAYS, UPGRADES, SIZES };
})(window);
