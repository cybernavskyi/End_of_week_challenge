// One run as a pure state machine: every function returns a new state and leaves its argument alone.
// A call that makes no sense in the present phase returns the state it was given.
//
// No generator is stored: each choice draws from a seed made of the run's seed, the step and what is drawn.
import type { BoardKind, BoardSpec, CharmId, Door, DoorKind, Grade, Meta, RunState, ShopItem } from '../contracts';
import { mix, mulberry, type Rng } from './rng';
import * as T from './tuning';

export const BOARDS_PER_RUN = 12, MAX_DEPTH = 5;

/**
 * The charms unlocked when the run began travel with it, since next() and chooseDoor() do not see Meta. The field is
 * not in the shared RunState; without it the starting eight are used.
 */
export type RunWithPool = RunState & { pool?: CharmId[] };

const SALT = { doors: 1, doorsAgain: 2, offer: 3, shop: 4, board: 5 } as const;
const BOARD_KINDS: readonly BoardKind[] = ['plain', 'thorns', 'pearls', 'boss'];
const LESSONS: readonly NonNullable<BoardSpec['lesson']>[] = ['three', 'four', 'oblong'];
const LESSON_PINS = { three: 3, four: 4, oblong: 4 } as const;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const has = (run: RunState, charm: CharmId): boolean => run.charms.includes(charm);
/** Is this rule of the depths in force? */
const deep = (depth: number, rule: T.DepthRule): boolean => T.DEPTH_RULES.indexOf(rule) < depth;
const isBossStep = (step: number): boolean => step % T.BOARDS_PER_WATER === T.BOARDS_PER_WATER - 1;

export function water(step: number): number {
  return clamp(Math.floor(step / T.BOARDS_PER_WATER), 0, 2);
}

// ---------------------------------------------------------------- the start

export function newRun(meta: Meta, seed: number, depth: number): RunState {
  const s = seed >>> 0;
  const d = clamp(Math.floor(depth) || 0, 0, MAX_DEPTH);
  const tank = T.START_TANK + meta.upgrades.tank * T.UPGRADE.tankSoap - (deep(d, 'tank') ? T.DEPTH.tankLess : 0);
  const run: RunWithPool = {
    v: 1,
    seed: s,
    depth: d,
    step: 0,
    phase: 'board',
    tank,
    tankMax: tank + T.TANK_ROOM,
    pearls: meta.upgrades.purse * T.UPGRADE.pursePearls,
    earned: 0,
    charms: [],
    windUsed: false,
    freePops: meta.upgrades.pops * T.UPGRADE.freePops,
    doorCount: 2 + meta.upgrades.door,
    pops: 0,
    door: null,
    doors: [],
    offer: [],
    shop: [],
    sprung: 0,
    result: null,
    perfects: 0,
    bestStreak: 0,
    streak: 0,
    pool: T.CHARMS.filter((c) => meta.charms.includes(c)),
  };
  run.door = meta.bestStep < LESSONS.length ? lessonDoor(run, 0) : boardDoor(run, 'plain');
  if (meta.upgrades.head > 0) {
    const offer = drawOffer(run);
    if (offer.length > 0) return { ...run, phase: 'charm', offer } as RunState;
  }
  return run;
}

// ---------------------------------------------------------------- one board

/** Cost of the next burst on this board, 0 when free. */
export function popPrice(run: RunState): number {
  const free = run.freePops + (has(run, 'straw') ? T.CHARM.strawPops : 0);
  if (run.pops < free) return 0;
  const price = deep(run.depth, 'pops') ? T.DEPTH.popPrice : T.POP_PRICE;
  return has(run, 'glycerin') ? price * T.CHARM.glycerinFactor : price;
}

/** Bursts never empty the tank. */
export function canPop(run: RunState): boolean {
  if (run.phase !== 'board') return false;
  const price = popPrice(run);
  return price === 0 || run.tank - price > 1e-9;
}

export function chargePop(run: RunState): RunState {
  if (!canPop(run)) return run;
  return { ...run, tank: run.tank - popPrice(run), pops: run.pops + 1 };
}

export function gradeOf(length: number, best: number): Grade {
  const share = best > 0 ? (length - best) / best : 0;
  if (share < T.GRADE_LIMITS.perfect) return 'perfect';
  if (share < T.GRADE_LIMITS.great) return 'great';
  if (share < T.GRADE_LIMITS.good) return 'good';
  return 'rough';
}

export function finishBoard(run: RunState, o: { length: number; best: number; pearlsJoined: number }): RunState {
  if (run.phase !== 'board' || !run.door) return run;
  const grade = gradeOf(o.length, o.best);
  const perfect = grade === 'perfect';
  const waste = Math.max(0, o.length - o.best);

  let paid = has(run, 'cushion') ? Math.max(0, waste - T.CHARM.cushionSoap) : waste;
  if (has(run, 'sponge')) paid *= 1 - T.CHARM.spongeShare;

  // Soap given back counts before the tank is called empty: a perfect net never ends a run.
  const back = perfect ? T.PERFECT_REFUND + (has(run, 'ribbon') ? T.CHARM.ribbonSoap : 0) : 0;
  const left = run.tank - paid;
  let tank = Math.min(run.tankMax, left + back);
  const refund = perfect ? Math.max(0, tank - left) : 0;

  let saved = false;
  if (tank <= 1e-9) {
    if (!has(run, 'wind') || run.windUsed) {
      // The board that empties the tank is not finished and pays nothing.
      const result = { grade, length: o.length, best: o.best, waste, paid, refund, pearls: 0, saved };
      return { ...run, phase: 'lost', tank: 0, result, streak: 0 };
    }
    saved = true;
    tank = Math.min(run.tankMax, T.CHARM.windSoap);
  }

  const kind = run.door.kind;
  const pearls =
    T.GRADE_PEARLS[grade] +
    Math.max(0, Math.floor(o.pearlsJoined)) * (T.PEARL_PIN_PEARLS + (has(run, 'diver') ? T.CHARM.diverPearls : 0)) +
    (kind === 'thorns' ? T.THORNS_PEARLS : 0) +
    (kind === 'boss' ? T.BOSS_PEARLS : 0);
  const streak = perfect ? run.streak + 1 : 0;
  return {
    ...run,
    phase: 'result',
    step: run.step + 1,
    tank,
    windUsed: run.windUsed || saved,
    pearls: run.pearls + pearls,
    earned: run.earned + pearls,
    result: { grade, length: o.length, best: o.best, waste, paid, refund, pearls, saved },
    perfects: run.perfects + (perfect ? 1 : 0),
    streak,
    bestStreak: Math.max(run.bestStreak, streak),
  };
}

// ---------------------------------------------------------------- between boards

export function next(run: RunState): RunState {
  if (run.phase !== 'result') return run;
  if (run.step >= BOARDS_PER_RUN) return { ...run, phase: 'won' };

  const lesson = run.door?.spec?.lesson;
  const following = lesson ? LESSONS.indexOf(lesson) + 1 : LESSONS.length;
  if (following < LESSONS.length) return enterBoard(run, lessonDoor(run, following));

  if (run.door?.kind === 'boss') {
    const offer = drawOffer(run);
    if (offer.length > 0) return { ...run, phase: 'charm', offer };
  }
  return openDoors(run, false);
}

export function takeCharm(run: RunState, index: number | null): RunState {
  if (run.phase !== 'charm') return run;
  let after: RunState = { ...run, offer: [] };
  if (index !== null) {
    const charm = run.offer[index];
    if (charm === undefined) return run;
    after = addCharm(after, charm);
  }
  // Before the first board the door was fixed when the run began.
  if (run.step === 0 && run.door) return enterBoard(after, run.door);
  return openDoors(after, false);
}

export function chooseDoor(run: RunState, index: number): RunState {
  if (run.phase !== 'doors') return run;
  const door = run.doors[index];
  if (!door) return run;
  if (door.kind === 'shop') return { ...run, phase: 'shop', door, doors: [], shop: stockShop(run) };
  if (door.kind === 'spring') {
    const base = deep(run.depth, 'springs') ? T.DEPTH.springSoap : T.SPRING_SOAP;
    const tank = Math.min(run.tankMax, run.tank + base * (has(run, 'kettle') ? T.CHARM.kettleFactor : 1));
    return { ...run, phase: 'spring', door, doors: [], sprung: tank - run.tank, tank };
  }
  return enterBoard(run, door);
}

export function buy(run: RunState, index: number): RunState {
  if (run.phase !== 'shop') return run;
  const item = run.shop[index];
  if (!item || item.sold || item.price > run.pearls) return run;
  if (item.charm === 'soap' && run.tank >= run.tankMax) return run;

  let shop = run.shop.map((it, i) => (i === index ? { ...it, sold: true } : it));
  const paid: RunState = { ...run, pearls: run.pearls - item.price };
  if (item.charm === 'soap') return { ...paid, shop, tank: Math.min(run.tankMax, run.tank + T.SHOP_SOAP) };
  // The penny works at once, on what is still on the shelf.
  if (item.charm === 'penny') {
    shop = shop.map((it) => (it.sold ? it : { ...it, price: Math.max(0, it.price - T.CHARM.pennyOff) }));
  }
  return { ...addCharm(paid, item.charm), shop };
}

export function leave(run: RunState): RunState {
  if (run.phase !== 'shop' && run.phase !== 'spring') return run;
  return openDoors({ ...run, shop: [], sprung: 0 }, true);
}

// ---------------------------------------------------------------- inside

function enterBoard(run: RunState, door: Door): RunState {
  return { ...run, phase: 'board', door, doors: [], result: null, pops: 0 };
}

function addCharm(run: RunState, charm: CharmId): RunState {
  const after: RunState = { ...run, charms: [...run.charms, charm] };
  if (charm === 'barrel') {
    after.tankMax += T.CHARM.barrelSoap;
    after.tank = Math.min(after.tankMax, after.tank + T.CHARM.barrelSoap);
  }
  return after;
}

/** boardsOnly: after a shop or a spring, so nobody can live on springs. */
function openDoors(run: RunState, boardsOnly: boolean): RunState {
  return { ...run, phase: 'doors', doors: drawDoors(run, boardsOnly), result: null };
}

function drawDoors(run: RunState, boardsOnly: boolean): Door[] {
  if (isBossStep(run.step)) return [boardDoor(run, 'boss')];
  const rng = mulberry(mix(run.seed, boardsOnly ? SALT.doorsAgain : SALT.doors, run.step));
  // At least one door is a board; the rest come from everything that makes sense now.
  const kinds: DoorKind[] = [drawKind(rng, ['plain', 'thorns', 'pearls'])];
  const others: (keyof typeof T.DOOR_WEIGHTS)[] = ['plain', 'thorns', 'pearls'];
  if (!boardsOnly) {
    if (run.pearls >= shopPrice(run, T.SHOP_SOAP_PRICE)) others.push('shop');
    if (run.tankMax - run.tank >= T.SPRING_MIN_ROOM) others.push('spring');
  }
  while (kinds.length < run.doorCount) {
    const left = others.filter((k) => !kinds.includes(k));
    if (left.length === 0) break;
    kinds.push(drawKind(rng, left));
  }
  return shuffled(rng, kinds).map((k) => (k === 'shop' || k === 'spring' ? { kind: k, spec: null } : boardDoor(run, k)));
}

function drawKind(rng: Rng, kinds: (keyof typeof T.DOOR_WEIGHTS)[]): keyof typeof T.DOOR_WEIGHTS {
  let at = rng() * kinds.reduce((sum, k) => sum + T.DOOR_WEIGHTS[k], 0);
  for (const k of kinds) {
    at -= T.DOOR_WEIGHTS[k];
    if (at < 0) return k;
  }
  return kinds[kinds.length - 1]!;
}

function shuffled<X>(rng: Rng, list: readonly X[]): X[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function boardDoor(run: RunState, kind: BoardKind): Door {
  const w = water(run.step) as 0 | 1 | 2;
  let thorns = T.THORNS[kind][w];
  if (thorns > 0) {
    if (deep(run.depth, 'thorns')) thorns += T.DEPTH.extraThorns;
    if (has(run, 'duck')) thorns = Math.max(0, thorns - T.CHARM.duckThorns);
  }
  return {
    kind,
    spec: {
      seed: mix(run.seed, SALT.board, run.step, BOARD_KINDS.indexOf(kind)),
      kind,
      pins: T.PINS_BY_STEP[run.step] ?? 3,
      thorns,
      pearls: T.PEARL_PINS[kind][w],
      minGap: (T.GAP_BY_STEP[run.step] ?? 0) * (deep(run.depth, 'gaps') ? T.DEPTH.gapFactor : 1),
    },
  };
}

function lessonDoor(run: RunState, index: number): Door {
  const lesson = LESSONS[index]!;
  const seed = mix(run.seed, SALT.board, index, 0);
  return { kind: 'plain', spec: { seed, kind: 'plain', pins: LESSON_PINS[lesson], thorns: 0, pearls: 0, minGap: 0, lesson } };
}

/** Unlocked charms not in hand, in a random order. */
function drawCharms(run: RunWithPool, salt: number, count: number): CharmId[] {
  const pool = run.pool ?? T.STARTER_CHARMS;
  const left = T.CHARMS.filter((c) => pool.includes(c) && !run.charms.includes(c));
  return shuffled(mulberry(mix(run.seed, salt, run.step)), left).slice(0, count);
}

function drawOffer(run: RunState): CharmId[] {
  return drawCharms(run, SALT.offer, T.OFFER_SIZE);
}

function shopPrice(run: RunState, price: number): number {
  return has(run, 'penny') ? Math.max(0, price - T.CHARM.pennyOff) : price;
}

function stockShop(run: RunState): ShopItem[] {
  const charms = drawCharms(run, SALT.shop, T.SHOP_CHARMS);
  return [
    ...charms.map((charm) => ({ charm, price: shopPrice(run, T.SHOP_CHARM_PRICE), sold: false })),
    { charm: 'soap' as const, price: shopPrice(run, T.SHOP_SOAP_PRICE), sold: false },
  ];
}
