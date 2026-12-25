// Every number of the run and the workshop, in one place. Set with dev/balance.ts (see plans/T02-run-and-meta.md).
import type { BoardKind, CharmId, Grade, ThemeId, UpgradeId } from '../contracts';

// ---------------------------------------------------------------- the run

export const BOARDS = 12;
export const BOARDS_PER_WATER = 4;
export const DEPTHS = 5;

/** Soap at the start of a run, and how much more than that the tank can hold. */
export const START_TANK = 3.25;
export const TANK_ROOM = 1.75;

export const POP_PRICE = 0.25;

/** Upper limits of waste as a share of the best net. */
export const GRADE_LIMITS = { perfect: 0.003, great: 0.02, good: 0.05 } as const;
export const GRADE_PEARLS: Readonly<Record<Grade, number>> = { perfect: 3, great: 2, good: 1, rough: 0 };
export const PERFECT_REFUND = 0.75;

export const THORNS_PEARLS = 1;
export const BOSS_PEARLS = 3;
export const PEARL_PIN_PEARLS = 2;

export const SPRING_SOAP = 2;

/** Required pins by step; steps 3, 7 and 11 are the bosses. */
export const PINS_BY_STEP: readonly number[] = [3, 4, 5, 5, 5, 6, 7, 7, 7, 8, 8, 9];
/** How much longer the obvious net is than the best one, at least, by step. */
export const GAP_BY_STEP: readonly number[] = [0, 0.02, 0.025, 0.03, 0.03, 0.03, 0.03, 0.05, 0.03, 0.03, 0.03, 0.06];

/** Thorns and pearl pins by water (0, 1, 2). */
export const THORNS: Readonly<Record<BoardKind, readonly [number, number, number]>> = {
  plain: [0, 0, 0],
  thorns: [2, 3, 4],
  pearls: [0, 0, 0],
  boss: [2, 3, 4],
};
export const PEARL_PINS: Readonly<Record<BoardKind, readonly [number, number, number]>> = {
  plain: [0, 0, 0],
  thorns: [0, 0, 0],
  pearls: [2, 2, 3],
  boss: [1, 1, 1],
};

/** How likely each door is to be drawn, before the rules about what makes sense now. */
export const DOOR_WEIGHTS = { plain: 3, thorns: 4, pearls: 3, shop: 2, spring: 0.75 } as const;
/** A spring is not offered when the tank has less room than this. */
export const SPRING_MIN_ROOM = 0.5;

export const OFFER_SIZE = 3;

export const SHOP_CHARMS = 2;
export const SHOP_CHARM_PRICE = 8;
export const SHOP_SOAP_PRICE = 4;
export const SHOP_SOAP = 1.5;

// ---------------------------------------------------------------- the charms

export const CHARMS: readonly CharmId[] = [
  'glycerin', 'straw', 'goggles', 'level', 'barrel', 'duck', 'compass',
  'ribbon', 'diver', 'sponge', 'cushion', 'wind', 'kettle', 'penny',
];

export const CHARM = {
  glycerinFactor: 0.5,
  strawPops: 2,
  /** the level lamp lights within this share of the best net (used by the app) */
  levelWithin: 0.01,
  barrelSoap: 4,
  duckThorns: 1,
  ribbonSoap: 1,
  diverPearls: 1,
  spongeShare: 0.25,
  cushionSoap: 0.4,
  windSoap: 4,
  kettleFactor: 2,
  pennyOff: 1,
} as const;

// ---------------------------------------------------------------- the depths

/** Depth d applies the first d of these, each one clear thing. */
export type DepthRule = 'gaps' | 'pops' | 'springs' | 'thorns' | 'tank';
export const DEPTH_RULES: readonly DepthRule[] = [
  'gaps', // the obvious net is further from the best one
  'pops', // a burst costs more
  'springs', // a spring gives less
  'thorns', // one more thorn wherever there are thorns
  'tank', // less soap at the start
];
export const DEPTH = {
  gapFactor: 1.5,
  popPrice: 0.4,
  springSoap: 1,
  extraThorns: 1,
  tankLess: 2,
} as const;

// ---------------------------------------------------------------- the workshop

export const UPGRADES: readonly UpgradeId[] = ['tank', 'pops', 'head', 'door', 'purse'];
/** One price per level. */
export const UPGRADE_PRICES: Readonly<Record<UpgradeId, readonly number[]>> = {
  tank: [10, 20, 35],
  pops: [14, 30],
  head: [18],
  door: [16],
  purse: [6, 12],
};
export const UPGRADE = { tankSoap: 1.5, freePops: 1, pursePearls: 2 } as const;

/** Easy to grasp from one line; the six others are bought. */
export const STARTER_CHARMS: readonly CharmId[] = [
  'glycerin', 'straw', 'barrel', 'duck', 'ribbon', 'diver', 'kettle', 'penny',
];
export const CHARM_PRICES: Readonly<Partial<Record<CharmId, number>>> = {
  goggles: 8,
  cushion: 12,
  sponge: 10,
  level: 12,
  compass: 14,
  wind: 16,
};

export const THEMES: readonly ThemeId[] = ['lagoon', 'sherbet', 'meadow', 'dusk'];
export const THEME_PRICES: Readonly<Record<ThemeId, number>> = { lagoon: 0, sherbet: 8, meadow: 12, dusk: 16 };
