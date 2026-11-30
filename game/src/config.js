// EMBERFALL — tuning constants. One place holds every number the game
// balances on, so a balance pass touches this file and nothing else.
export const VIEW = { width: 1280, height: 720 };

export const WORLD = {
  width: 2600,
  height: 1900,
  /** Fixed simulation step, seconds. The loop accumulates real time into these. */
  step: 1 / 60,
  /** How far the camera may wander past the world edge, pixels. */
  margin: 60,
};

// A full day is DAY_SECONDS long; the fractions below split it into phases.
export const DAY = {
  length: 170,
  dawn: 0.06,
  day: 0.55,
  dusk: 0.12,
  night: 0.27,
  /** Days to survive before the island lets you go home. */
  goal: 5,
};

export const PLAYER = {
  radius: 20,
  walkSpeed: 205,
  sprintSpeed: 300,
  maxHealth: 100,
  maxHunger: 100,
  maxStamina: 100,
  /** Hunger lost per second while walking; sprinting costs more. */
  hungerDrain: 0.55,
  hungerSprintDrain: 1.15,
  staminaDrain: 26,
  staminaRegen: 20,
  /** Health lost per second while starving (hunger at zero). */
  starveDps: 3,
  /** Health regained per second near a lit campfire while fed. */
  firesideHeal: 2.2,
  attackRange: 78,
  attackArc: 1.15,
  attackCooldown: 0.42,
  attackDamage: 16,
  gatherRange: 96,
  gatherTime: 0.55,
};

export const WOLF = {
  radius: 17,
  /** Wolves lope; an alpha is bigger, slower and hits much harder. */
  speed: 158,
  alphaSpeed: 118,
  maxHealth: 46,
  alphaHealth: 120,
  damage: 9,
  alphaDamage: 20,
  attackRange: 46,
  attackCooldown: 0.9,
  /** How close a wolf must be to notice the player in daylight. */
  senseDay: 420,
  /** At night they smell the fire and come from much further. */
  senseNight: 780,
  /** Wolves keep this far from a lit campfire unless starving (night 4+). */
  fireFear: 150,
};

/** What a resource node gives, and how many hits it takes. */
export const NODE = {
  tree: { hits: 4, yield: { wood: 3 }, respawn: 9999 },
  rock: { hits: 5, yield: { stone: 3 }, respawn: 9999 },
  bush: { hits: 2, yield: { berry: 4, fiber: 1 }, respawn: 9999 },
  grass: { hits: 1, yield: { fiber: 2 }, respawn: 9999 },
};

/** Food values: how much hunger one item restores. */
export const FOOD = {
  berry: 12,
  meat: 14,
  cooked: 34,
};

/** Crafting recipes. cost is paid from the inventory; build places a
 *  structure at the player's feet (campfire, wall, shelter, torch is held). */
export const RECIPES = [
  {
    id: 'campfire', name: 'Campfire', key: '1',
    cost: { wood: 5, stone: 3 },
    desc: 'Light, warmth and a place to cook. Wolves keep their distance.',
    build: 'fire',
  },
  {
    id: 'torch', name: 'Torch', key: '2',
    cost: { wood: 2, fiber: 1 },
    desc: 'Carry light into the dark. Burns for the rest of the night.',
    build: 'torch',
  },
  {
    id: 'axe', name: 'Stone Axe', key: '3',
    cost: { stone: 3, wood: 2 },
    desc: 'Chop twice as fast, hit twice as hard. One per survivor.',
    build: 'tool',
  },
  {
    id: 'spear', name: 'Ash Spear', key: '4',
    cost: { wood: 4, stone: 2 },
    desc: 'Long reach, heavy thrust. Keeps wolves at arm\u2019s length.',
    build: 'tool',
  },
  {
    id: 'wall', name: 'Palisade Wall', key: '5',
    cost: { wood: 4 },
    desc: 'A stout log wall. Wolves must go around it.',
    build: 'wall',
  },
  {
    id: 'shelter', name: 'Lean-to Shelter', key: '6',
    cost: { wood: 8, fiber: 4 },
    desc: 'A roof of boughs. Resting under it mends wounds fast.',
    build: 'shelter',
  },
  {
    id: 'bandage', name: 'Fiber Bandage', key: '7',
    cost: { fiber: 2 },
    desc: 'Bind a wound: restores 30 health at once.',
    build: 'use',
  },
  {
    id: 'cook', name: 'Cook Meat', key: '8',
    cost: { meat: 1 },
    desc: 'Needs a lit campfire nearby. Raw meat becomes a real meal.',
    build: 'cook',
  },
];

/** Item display: the icon glyph and label the HUD and crafting panel show. */
export const ITEMS = {
  wood: { icon: '\u{1FAB5}', label: 'Wood' },
  stone: { icon: '\u{1FAA8}', label: 'Stone' },
  fiber: { icon: '\u{1F33E}', label: 'Fiber' },
  berry: { icon: '\u{1FAD0}', label: 'Berries' },
  meat: { icon: '\u{1F356}', label: 'Raw Meat' },
  cooked: { icon: '\u{1F357}', label: 'Cooked Meat' },
  torch: { icon: '\u{1F525}', label: 'Torch' },
  axe: { icon: '\u{1FA93}', label: 'Stone Axe' },
  spear: { icon: '\u{1F5E1}', label: 'Ash Spear' },
  bandage: { icon: '\u{1FA79}', label: 'Bandage' },
};

/** The island's palette, one dusk-to-dawn ramp the renderer interpolates. */
export const PALETTE = {
  grassDay: '#5d8a48',
  grassNight: '#1d2f22',
  grassDusk: '#7a6a3e',
  dirt: '#8a6b48',
  waterDay: '#3f7f9e',
  waterNight: '#0f2733',
  skyDay: '#bfd9e8',
  skyNight: '#0a1220',
};
