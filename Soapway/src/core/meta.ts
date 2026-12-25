// What outlives a run: the bank, the workshop, and reading both saves back safely.
import type {
  BoardKind, BoardResult, BoardSpec, CharmId, Door, DoorKind, Grade, Meta, Phase, RunState, ShopItem, ThemeId, UpgradeId, WorkshopItem,
} from '../contracts';
import { BOARDS_PER_RUN, MAX_DEPTH, type RunWithPool } from './run';
import * as T from './tuning';

export function newMeta(): Meta {
  return {
    v: 1,
    bank: 0,
    upgrades: { tank: 0, pops: 0, head: 0, door: 0, purse: 0 },
    charms: [...T.STARTER_CHARMS],
    themes: ['lagoon'],
    theme: 'lagoon',
    depthOpen: 0,
    runs: 0,
    wins: 0,
    perfects: 0,
    bestStep: 0,
  };
}

/** Call once per run, when it is over. */
export function bankRun(meta: Meta, run: RunState): Meta {
  if (run.phase !== 'won' && run.phase !== 'lost') return meta;
  const won = run.phase === 'won';
  return {
    ...meta,
    bank: meta.bank + run.earned,
    runs: meta.runs + 1,
    wins: meta.wins + (won ? 1 : 0),
    perfects: meta.perfects + run.perfects,
    bestStep: Math.max(meta.bestStep, run.step),
    depthOpen: won ? Math.max(meta.depthOpen, Math.min(MAX_DEPTH, run.depth + 1)) : meta.depthOpen,
  };
}

/** Everything on the shelves, owned things included. */
export function workshop(meta: Meta): WorkshopItem[] {
  return [
    ...T.UPGRADES.map((id): WorkshopItem => {
      const prices = T.UPGRADE_PRICES[id];
      const level = meta.upgrades[id];
      return { type: 'upgrade', id, level, max: prices.length, price: prices[level] ?? null };
    }),
    ...T.CHARMS.filter((id) => !T.STARTER_CHARMS.includes(id)).map((id): WorkshopItem => (
      { type: 'charm', id, owned: meta.charms.includes(id), price: T.CHARM_PRICES[id] ?? 0 }
    )),
    ...T.THEMES.map((id): WorkshopItem => ({ type: 'theme', id, owned: meta.themes.includes(id), price: T.THEME_PRICES[id] })),
  ];
}

/** The price is looked up again, so an item from an older list cannot be bought cheaply or twice. */
export function purchase(meta: Meta, item: WorkshopItem): Meta {
  const now = workshop(meta).find((it) => it.type === item.type && it.id === item.id);
  if (!now || now.price === null || now.price > meta.bank) return meta;
  const bank = meta.bank - now.price;
  switch (now.type) {
    case 'upgrade':
      return { ...meta, bank, upgrades: { ...meta.upgrades, [now.id]: now.level + 1 } };
    case 'charm':
      return now.owned ? meta : { ...meta, bank, charms: [...meta.charms, now.id] };
    case 'theme':
      return now.owned ? meta : { ...meta, bank, themes: [...meta.themes, now.id] };
  }
}

// ---------------------------------------------------------------- reading saves

type Fields = Record<string, unknown>;

const PHASES: readonly Phase[] = ['charm', 'board', 'result', 'doors', 'shop', 'spring', 'won', 'lost'];
const BOARD_KINDS: readonly BoardKind[] = ['plain', 'thorns', 'pearls', 'boss'];
const GRADES: readonly Grade[] = ['perfect', 'great', 'good', 'rough'];
const LESSONS: readonly NonNullable<BoardSpec['lesson']>[] = ['three', 'four', 'oblong'];
const MANY = 1e9;

function readObject(json: string | null): Fields | null {
  if (json === null) return null;
  try {
    return asFields(JSON.parse(json));
  } catch {
    return null;
  }
}

function asFields(v: unknown): Fields | null {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Fields) : null;
}

function num(v: unknown, lo: number, hi: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
}

function int(v: unknown, lo: number, hi: number, fallback: number): number {
  return Math.floor(num(v, lo, hi, fallback));
}

function oneOf<X extends string>(v: unknown, all: readonly X[]): X | null {
  return all.find((x) => x === v) ?? null;
}

/** The known values among v, each once, in the saved order. */
function known<X extends string>(v: unknown, all: readonly X[]): X[] {
  return [...new Set(readList(v, (x) => oneOf(x, all)))];
}

function union<X>(a: readonly X[], b: readonly X[]): X[] {
  return [...new Set([...a, ...b])];
}

export function parseMeta(json: string | null): Meta {
  const m = readObject(json);
  if (!m || m.v !== 1) return newMeta();
  const up = asFields(m.upgrades) ?? {};
  const level = (id: UpgradeId): number => int(up[id], 0, T.UPGRADE_PRICES[id].length, 0);
  const themes: ThemeId[] = union(['lagoon'], known(m.themes, T.THEMES));
  const runs = int(m.runs, 0, MANY, 0);
  return {
    v: 1,
    bank: int(m.bank, 0, MANY, 0),
    upgrades: { tank: level('tank'), pops: level('pops'), head: level('head'), door: level('door'), purse: level('purse') },
    charms: union(T.STARTER_CHARMS, known(m.charms, T.CHARMS)),
    themes,
    theme: oneOf(m.theme, themes) ?? 'lagoon',
    depthOpen: int(m.depthOpen, 0, MAX_DEPTH, 0),
    runs,
    wins: int(m.wins, 0, runs, 0),
    perfects: int(m.perfects, 0, MANY, 0),
    bestStep: int(m.bestStep, 0, BOARDS_PER_RUN, 0),
  };
}

function readSpec(v: unknown, kind: BoardKind): BoardSpec | null {
  const s = asFields(v);
  if (!s || s.kind !== kind || typeof s.seed !== 'number' || typeof s.pins !== 'number') return null;
  const spec: BoardSpec = {
    seed: int(s.seed, 0, 0xffffffff, 0),
    kind,
    pins: int(s.pins, 3, 10, 3),
    thorns: int(s.thorns, 0, 6, 0),
    pearls: int(s.pearls, 0, 4, 0),
    minGap: num(s.minGap, 0, 0.2, 0),
  };
  const lesson = oneOf(s.lesson, LESSONS);
  return lesson ? { ...spec, lesson } : spec;
}

function readDoor(v: unknown): Door | null {
  const d = asFields(v);
  if (!d) return null;
  const plain = oneOf<DoorKind>(d.kind, ['shop', 'spring']);
  if (plain) return { kind: plain, spec: null };
  const kind = oneOf(d.kind, BOARD_KINDS);
  const spec = kind && readSpec(d.spec, kind);
  return kind && spec ? { kind, spec } : null;
}

function readShopItem(v: unknown): ShopItem | null {
  const s = asFields(v);
  const charm = s && oneOf<CharmId | 'soap'>(s.charm, [...T.CHARMS, 'soap']);
  // Without a price it cannot be sold.
  if (!s || !charm || typeof s.price !== 'number') return null;
  return { charm, price: int(s.price, 0, 99, T.SHOP_CHARM_PRICE), sold: s.sold === true };
}

function readResult(v: unknown): BoardResult | null {
  const r = asFields(v);
  const grade = r && oneOf(r.grade, GRADES);
  if (!r || !grade) return null;
  const size = (x: unknown): number => num(x, 0, 1000, 0);
  return {
    grade,
    length: size(r.length),
    best: size(r.best),
    waste: size(r.waste),
    paid: size(r.paid),
    refund: size(r.refund),
    pearls: int(r.pearls, 0, 999, 0),
    saved: r.saved === true,
  };
}

function readList<X>(v: unknown, read: (x: unknown) => X | null): X[] {
  return Array.isArray(v) ? v.map(read).filter((x): x is X => x !== null) : [];
}

/** null when there is nothing to go on with: the numbers can be mended, the phase's own data cannot. */
export function parseRun(json: string | null): RunState | null {
  const r = readObject(json);
  if (!r || r.v !== 1) return null;
  const phase = oneOf(r.phase, PHASES);
  if (!phase || typeof r.seed !== 'number' || typeof r.step !== 'number' || typeof r.tank !== 'number') return null;

  const charms = known(r.charms, T.CHARMS);
  const unlocked = union(T.STARTER_CHARMS, known(r.pool, T.CHARMS));
  const pool = T.CHARMS.filter((c) => unlocked.includes(c));
  const tankMax = num(r.tankMax, 1, 99, T.START_TANK + T.TANK_ROOM);
  const run: RunWithPool = {
    v: 1,
    seed: int(r.seed, 0, 0xffffffff, 0),
    depth: int(r.depth, 0, MAX_DEPTH, 0),
    step: int(r.step, 0, BOARDS_PER_RUN, 0),
    phase,
    tank: num(r.tank, 0, tankMax, 0),
    tankMax,
    pearls: int(r.pearls, 0, 9999, 0),
    earned: int(r.earned, 0, 9999, 0),
    charms,
    windUsed: r.windUsed === true,
    freePops: int(r.freePops, 0, T.UPGRADE_PRICES.pops.length * T.UPGRADE.freePops, 0),
    doorCount: int(r.doorCount, 2, 3, 2),
    pops: int(r.pops, 0, 9999, 0),
    door: readDoor(r.door),
    doors: readList(r.doors, readDoor).slice(0, 3),
    offer: known(r.offer, pool).filter((c) => !charms.includes(c)).slice(0, T.OFFER_SIZE),
    shop: readList(r.shop, readShopItem),
    sprung: num(r.sprung, 0, 99, 0),
    result: readResult(r.result),
    perfects: int(r.perfects, 0, BOARDS_PER_RUN, 0),
    bestStreak: int(r.bestStreak, 0, BOARDS_PER_RUN, 0),
    streak: int(r.streak, 0, BOARDS_PER_RUN, 0),
    pool,
  };
  return playable(run) ? run : null;
}

function playable(run: RunState): boolean {
  if (run.phase === 'won') return run.step === BOARDS_PER_RUN;
  if (run.phase === 'lost') return true;
  if (run.tank <= 0) return false;
  if (run.phase === 'result') return run.result !== null && !!run.door?.spec && run.step > 0;
  if (run.step >= BOARDS_PER_RUN) return false;
  switch (run.phase) {
    case 'board': return !!run.door?.spec;
    case 'charm': return run.offer.length > 0 && !!run.door?.spec;
    case 'doors': return run.doors.length > 0;
    case 'shop': return run.shop.length > 0;
    case 'spring': return true;
  }
}
