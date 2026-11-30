// Every tuning number and colour in one place. The world is a fixed 2560x1600 map; the
// renderer shows a 1280x720 window of it through a camera that follows the survivor.

export const WORLD = { width: 2560, height: 1600 };

/** The view the renderer paints: a 1280x720 window onto the world. */
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day: 75 s of daylight, then 45 s of night. Survive 5 days to win. */
export const DAY = { daySeconds: 75, nightSeconds: 45, winDays: 5 };

export const PLAYER = {
  radius: 16,
  speed: 235,
  maxHealth: 100,
  maxHunger: 100,
  /** Hunger lost per second: day, then night. */
  hungerDrainDay: 0.34,
  hungerDrainNight: 0.5,
  /** Health lost per second while starving (hunger at zero). */
  starveDamage: 2.5,
  /** Health regained per second while resting beside a lit campfire. */
  fireHeal: 3,
  attackRange: 78,
  attackArc: 1.15,
  attackCooldown: 0.34,
  /** Damage of the starting hatchet, then of a crafted spear. */
  hatchetDamage: 10,
  spearDamage: 26,
  spearRangeBonus: 22,
  invulnerable: 0.9,
};

export const WOLF = {
  radius: 15,
  health: 30,
  speed: 168,
  /** How close a wolf gets before it bites. */
  biteRange: 34,
  damage: 8,
  biteCooldown: 1.1,
  /** Wolves keep this far from a lit campfire. */
  fireKeepAway: 190,
  /** Wolves spawned at nightfall: 2 plus one per day already survived. */
  basePack: 2,
};

/** Resource nodes scattered over the world at reset. */
export const NODES = { trees: 46, rocks: 20, bushes: 24, grass: 34, flowers: 60 };

/** Hits to fell a tree / break a rock, and what each hit yields. */
export const GATHER = {
  treeHits: 3, woodPerHit: 2,
  rockHits: 3, stonePerHit: 2,
  bushHits: 1, berriesPerHit: 3,
  grassHits: 1, fiberPerHit: 2,
};

/** Crafting recipes, keyed by the number key that crafts them. */
export const RECIPES = {
  campfire: { key: '1', name: '营火', cost: { wood: 5, stone: 3 }, hint: '驱狼 · 回血' },
  torch: { key: '2', name: '火把', cost: { wood: 2, fiber: 1 }, hint: '照亮黑夜' },
  spear: { key: '3', name: '木矛', cost: { wood: 3, stone: 2 }, hint: '攻击 +16' },
  bandage: { key: '4', name: '绷带', cost: { fiber: 2 }, hint: '恢复 30 生命' },
};

export const FOOD = { berryHunger: 18, meatHunger: 35 };

/** A whole day's rain chance, rolled at dawn. */
export const RAIN_CHANCE = 0.35;

export const PALETTE = {
  backdrop: '#0c0f14',
  grass: '#4a7c3a',
  grassDark: '#3e6b31',
  grassLight: '#578a44',
  dirt: '#7a5c38',
  dirtDark: '#6b4e2e',
  pond: '#3d7ea6',
  pondDeep: '#2c6384',
  pine: '#2c5e2e',
  pineDark: '#22491f',
  oak: '#5d8a3c',
  trunk: '#5a4026',
  rock: '#8d8d94',
  rockDark: '#6f6f76',
  bush: '#3f7a33',
  berry: '#d43d4e',
  fiber: '#b8c46a',
  flower: '#e8b64c',
  player: '#e8a34c',
  playerDark: '#b97a2e',
  hood: '#7a4a21',
  wolf: '#3a3f4a',
  wolfDark: '#2b2f38',
  wolfEye: '#ff4d4d',
  fire: '#ff9a2e',
  fireCore: '#ffd23e',
  ember: '#ff6b2e',
  night: '#0a1226',
  rain: '#9db8d6',
  panel: '#1c222c',
  panelEdge: '#39424f',
  text: '#f2ede2',
  muted: '#a8b0a0',
  health: '#e5484d',
  hunger: '#f2a93b',
  gold: '#f2c94c',
};

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'emberfall.best';

/** Points: a day survived, a wolf driven off, a resource gathered. */
export const SCORE = { day: 1000, wolfKill: 100, gather: 5 };

export const FONT = 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
