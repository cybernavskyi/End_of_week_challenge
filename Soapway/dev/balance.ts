// Plays whole runs with two kinds of player and prints how far each gets.
//
//   node dev/balance.ts [runs=120] [depth=0] [seed=1] [workers=4] [upgrades=none|some|all] [eye=0.04]
//
// greedy   joins the nearest pieces until all is one, then sets the net as it lies.
// careful  does the same, then tries up to four exchanges. It judges by eye: it guesses the gain of each possible
//          drag with an error, draws the most promising one if that seems worth the price, and pays again to go back
//          when the net got longer. It never looks at the best net.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { Anchor, Board, BoardSpec, CharmId, Meta, RunState } from '../src/contracts';
import type { Rng } from '../src/core/rng';
import type { SoapNet as Net } from '../src/core/net';

// Node strips types, but it does not guess extensions, nor does it know parameter properties unless asked to transform.
process.removeAllListeners('warning');
registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(/^\.\.?\//.test(specifier) && !/\.\w+$/.test(specifier) ? `${specifier}.ts` : specifier, context);
  },
  load(url, context, nextLoad) {
    if (!url.includes('/src/core/')) return nextLoad(url, context);
    return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(new URL(url), 'utf8'), { mode: 'transform' }) };
  },
});
const { SoapNet } = await import('../src/core/net');
const { makeBoard } = await import('../src/core/board');
const { mix, mulberry } = await import('../src/core/rng');
const R = await import('../src/core/run');
const { newMeta } = await import('../src/core/meta');
const T = await import('../src/core/tuning');

type Kind = 'greedy' | 'careful';
interface Job { runs: number; depth: number; seed: number; upgrades: string; eye: number; part: number; parts: number }
interface BoardNote { step: number; kind: string; waste: number; share: number; paid: number; popCost: number; pops: number; gap: number; pearls: number; stuck: boolean }
interface RunNote { kind: Kind; won: boolean; step: number; earned: number; charms: number; perfects: number; tanks: number[]; boards: BoardNote[] }

/** How far a careful player's guess of a gain is off, as a share of the net's length (standard deviation): the skill. */
const EYE = isMainThread ? 0 : (workerData as Job).eye;
const EXCHANGES = 4;

// ---------------------------------------------------------------- one board

function clone(net: Net): Net {
  // Nodes and films point at each other, so all fields are copied in one go.
  return Object.setPrototypeOf(structuredClone({ ...net }), SoapNet.prototype) as Net;
}

const pinAt = (board: Board, pin: number): Anchor => ({ type: 'pin', pin, x: board.pins[pin]!.x, y: board.pins[pin]!.y });

function gauss(rng: Rng): number {
  return Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
}

/** The nearest two pieces, again and again; a link that bursts on a thorn is not tried twice. */
function joinNearest(board: Board): Net | null {
  const net = new SoapNet(board.pins, board.thorns);
  const required = board.pins.filter((p) => p.kind === 'pin').map((p) => p.id);
  const tried = new Set<string>();
  for (let guard = 0; guard < 60 && !net.connected; guard++) {
    let best: { a: Anchor; b: Anchor; d: number; key: string } | null = null;
    for (const i of required) {
      for (const j of required) {
        if (i >= j) continue;
        const a = pinAt(board, i), b = pinAt(board, j);
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const key = `${i}-${j}`;
        if ((!best || d < best.d) && !tried.has(key) && !net.closesRing(a, b)) best = { a, b, d, key };
      }
    }
    if (!best) return null;
    tried.add(best.key);
    net.draw(best.a, best.b);
    net.settle();
  }
  return net.connected ? net : null;
}

/** Every drag from a pin to a pin or to the middle of a film that would exchange one film for another. */
function exchanges(net: Net, board: Board): { net: Net; gain: number }[] {
  const out: { net: Net; gain: number }[] = [];
  const pins = board.pins.filter((p) => p.kind === 'pin').map((p) => pinAt(board, p.id));
  const at = new Map(net.snapshot.nodes.map((n) => [n.id, n]));
  const films = net.snapshot.films.map((f): Anchor => {
    const a = at.get(f.a)!, b = at.get(f.b)!;
    return { type: 'film', film: f.id, t: 0.5, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  });
  for (const [i, from] of pins.entries()) {
    for (const to of [...pins.slice(i + 1), ...films]) {
      // Nobody expects much from a drag across the whole tray.
      if (Math.hypot(from.x - to.x, from.y - to.y) > 5.5 || !net.closesRing(from, to)) continue;
      const other = clone(net);
      if (!other.draw(from, to).ok) continue;
      other.settle();
      if (other.connected) out.push({ net: other, gain: net.length - other.length });
    }
  }
  return out;
}

// Making boards is most of the work and the same boards come back while numbers are tuned, so they are kept in
// .tmp/boards, under a name that changes with the code that makes them.
const source = ['geom', 'rng', 'net', 'steiner', 'board'].map((f) => readFileSync(new URL(`../src/core/${f}.ts`, import.meta.url), 'utf8')).join();
const hash = (s: string): string => createHash('sha1').update(s).digest('hex').slice(0, 16);
const shelf = join(import.meta.dirname, '..', '.tmp', 'boards', hash(source));
mkdirSync(shelf, { recursive: true });
let making = 0;

/** Runs draw from this many different boards of each kind and step, so that hundreds of runs fit into a minute. */
const VARIANTS = 40;

function boardOf(wanted: BoardSpec): Board {
  const spec = { ...wanted, seed: wanted.seed % VARIANTS };
  const file = join(shelf, `${hash(JSON.stringify(spec))}.json`);
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Board;
  } catch {
    const from = Date.now();
    const board = makeBoard(spec);
    making += Date.now() - from;
    writeFileSync(file, JSON.stringify(board));
    return board;
  }
}

function playBoard(start: RunState, kind: Kind, rng: Rng): { run: RunState; note: BoardNote } {
  const board = boardOf(start.door!.spec!);
  let run = start;
  let net = joinNearest(board);
  const stuck = net === null;
  let length = net?.length ?? board.best.length * 1.08;

  if (kind === 'careful' && net) {
    // An exchange that failed is not tried again; what it led to is known by its length.
    const failed = new Set<string>();
    for (let i = 0; i < EXCHANGES && R.canPop(run); i++) {
      let pick: { net: Net; gain: number } | null = null;
      // Someone who knows their eye is off by this much wants to see that much more than the price.
      let hope = R.popPrice(run) + EYE * length;
      for (const option of exchanges(net, board)) {
        if (failed.has(option.net.length.toFixed(3))) continue;
        const guess = option.gain + gauss(rng) * EYE * length;
        if (guess > hope) {
          hope = guess;
          pick = option;
        }
      }
      if (!pick) break;
      run = R.chargePop(run);
      if (pick.gain > 0) net = pick.net;
      else failed.add(pick.net.length.toFixed(3));
      // Going back costs a burst too; when even that cannot be paid, the worse net stays.
      if (pick.gain <= 0) {
        if (R.canPop(run)) run = R.chargePop(run);
        else net = pick.net;
      }
      length = net.length;
    }
  }

  let pearls = 0;
  if (net && run.tank > 3) {
    for (const p of board.pins) {
      if (p.kind !== 'pearl') continue;
      let best: Net | null = null;
      for (const f of net.snapshot.films) {
        const other = clone(net);
        if (!other.draw(pinAt(board, p.id), { type: 'film', film: f.id, t: 0.5, x: 0, y: 0 }).ok) continue;
        other.settle();
        if (other.connected && other.pearlsJoined > pearls && (!best || other.length < best.length)) best = other;
      }
      const most = kind === 'careful' ? 0.6 : 1.5;
      if (best && best.length - net.length < most) {
        net = best;
        pearls = net.pearlsJoined;
        length = net.length;
      }
    }
  }

  const popCost = start.tank - run.tank;
  const pops = run.pops;
  const after = R.finishBoard(run, { length, best: board.best.length, pearlsJoined: pearls });
  const r = after.result!;
  return {
    run: after,
    note: {
      step: start.step, kind: board.spec.kind, waste: r.waste, share: r.waste / r.best, paid: r.paid, popCost, pops, gap: board.gap,
      pearls: r.pearls, stuck,
    },
  };
}

// ---------------------------------------------------------------- one run

/** What a sensible player likes, best first. */
const TASTE: readonly CharmId[] = [
  'cushion', 'barrel', 'sponge', 'wind', 'straw', 'ribbon', 'glycerin', 'kettle', 'level', 'compass', 'duck', 'penny', 'diver', 'goggles',
];

function chooseDoor(run: RunState, kind: Kind, rng: Rng): number {
  const find = (k: string): number => run.doors.findIndex((d) => d.kind === k);
  if (kind === 'greedy') return Math.floor(rng() * run.doors.length);
  if (find('spring') >= 0 && run.tankMax - run.tank >= 1.5) return find('spring');
  if (find('shop') >= 0 && run.pearls >= T.SHOP_SOAP_PRICE) return find('shop');
  for (const k of ['pearls', 'plain', 'thorns', 'boss']) if (find(k) >= 0) return find(k);
  return 0;
}

function playRun(meta: Meta, seed: number, depth: number, kind: Kind): RunNote {
  const rng = mulberry(mix(seed, kind === 'greedy' ? 77 : 78));
  let run = R.newRun(meta, seed, depth);
  const notes: BoardNote[] = [];
  const tanks: number[] = [];
  while (run.phase !== 'won' && run.phase !== 'lost') {
    switch (run.phase) {
      case 'board': {
        tanks.push(run.tank);
        const played = playBoard(run, kind, rng);
        run = played.run;
        notes.push(played.note);
        break;
      }
      case 'charm': {
        const liked = kind === 'greedy' ? 0 : run.offer.reduce((b, c, i) => (TASTE.indexOf(c) < TASTE.indexOf(run.offer[b]!) ? i : b), 0);
        run = R.takeCharm(run, liked);
        break;
      }
      case 'result': run = R.next(run); break;
      case 'doors': run = R.chooseDoor(run, chooseDoor(run, kind, rng)); break;
      case 'shop': {
        const soap = run.shop.findIndex((i) => i.charm === 'soap');
        if (run.tank < 3) run = R.buy(run, soap);
        for (const c of TASTE) run = R.buy(run, run.shop.findIndex((i) => i.charm === c));
        if (run.tankMax - run.tank >= T.SHOP_SOAP) run = R.buy(run, soap);
        run = R.leave(run);
        break;
      }
      case 'spring': run = R.leave(run); break;
    }
  }
  return {
    kind, won: run.phase === 'won', step: run.step, earned: run.earned, charms: run.charms.length, perfects: run.perfects, tanks, boards: notes,
  };
}

function metaFor(upgrades: string): Meta {
  const meta: Meta = { ...newMeta(), runs: 1, bestStep: R.BOARDS_PER_RUN };
  if (upgrades === 'some') return { ...meta, upgrades: { tank: 1, pops: 1, head: 1, door: 0, purse: 1 } };
  if (upgrades === 'all') return { ...meta, upgrades: { tank: 3, pops: 2, head: 1, door: 1, purse: 2 }, charms: [...T.CHARMS] };
  return meta;
}

function work(job: Job): RunNote[] {
  const began = Date.now();
  const meta = metaFor(job.upgrades);
  const out: RunNote[] = [];
  for (let i = job.part; i < job.runs; i += job.parts) {
    for (const kind of ['greedy', 'careful'] as const) out.push(playRun(meta, mix(job.seed, i), job.depth, kind));
  }
  console.log(`worker ${job.part}: ${(making / 1000).toFixed(0)} s of ${((Date.now() - began) / 1000).toFixed(0)} s making boards`);
  return out;
}

// ---------------------------------------------------------------- the report

const mean = (v: readonly number[]): number => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN);
const quantile = (v: readonly number[], q: number): number => [...v].sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(q * v.length))] ?? NaN;
const percent = (v: number): string => `${(100 * v).toFixed(1)}%`;

function report(notes: readonly RunNote[]): void {
  for (const kind of ['greedy', 'careful'] as const) {
    const runs = notes.filter((n) => n.kind === kind);
    const lost = runs.filter((r) => !r.won);
    const all = runs.flatMap((r) => r.boards);
    const share = runs.filter((r) => r.won).length / runs.length;
    console.log(`\n${kind}: ${runs.length} runs, won ${percent(share)} (+/- ${percent(1.96 * Math.sqrt((share * (1 - share)) / runs.length))})`);
    // The board a lost run ended on, counted from 1.
    const ends = lost.map((r) => r.step + 1);
    console.log(`  lost on board: ${Array.from({ length: 12 }, (_, i) => `${i + 1}:${ends.filter((e) => e === i + 1).length}`).join(' ')}`);
    console.log(`  lost on boards 5 to 9: ${percent(ends.filter((e) => e >= 5 && e <= 9).length / Math.max(1, lost.length))} of the losses, median ${quantile(ends, 0.5)}`);
    const banked = lost.map((r) => r.earned);
    console.log(`  pearls of a lost run: median ${quantile(banked, 0.5)}, 10% ${quantile(banked, 0.1)}, 90% ${quantile(banked, 0.9)}; of any run: mean ${mean(runs.map((r) => r.earned)).toFixed(1)}`);
    console.log(`  a run: ${mean(runs.map((r) => r.charms)).toFixed(1)} charms, ${mean(runs.map((r) => r.perfects)).toFixed(1)} perfect nets; nets not joined by the bot: ${all.filter((b) => b.stuck).length} of ${all.length}`);
    console.log('  board  runs  tank  waste  share  paid  pops  popcost  gap   pearls');
    for (let s = 0; s < 12; s++) {
      const b = all.filter((x) => x.step === s);
      if (!b.length) continue;
      const tank = mean(runs.flatMap((r) => (r.tanks[s] === undefined ? [] : [r.tanks[s]!])));
      console.log(
        `  ${String(s + 1).padStart(5)} ${String(b.length).padStart(5)} ${tank.toFixed(2).padStart(5)} ${mean(b.map((x) => x.waste)).toFixed(2).padStart(6)}` +
        ` ${percent(mean(b.map((x) => x.share))).padStart(6)} ${mean(b.map((x) => x.paid)).toFixed(2).padStart(5)} ${mean(b.map((x) => x.pops)).toFixed(1).padStart(5)}` +
        ` ${mean(b.map((x) => x.popCost)).toFixed(2).padStart(8)} ${percent(mean(b.map((x) => x.gap))).padStart(5)} ${mean(b.map((x) => x.pearls)).toFixed(1).padStart(5)}`,
      );
    }
  }
}

if (isMainThread) {
  const [runs = '120', depth = '0', seed = '1', workers = '4', upgrades = 'none', eye = '0.04'] = process.argv.slice(2);
  const parts = Math.max(1, Math.min(4, availableParallelism(), Number(workers)));
  const began = Date.now();
  const parcels = await Promise.all(Array.from({ length: parts }, (_, part) => new Promise<RunNote[]>((resolve, reject) => {
    const workerData: Job = { runs: Number(runs), depth: Number(depth), seed: Number(seed), upgrades, eye: Number(eye), part, parts };
    new Worker(new URL(import.meta.url), { workerData }).once('message', resolve).once('error', reject);
  })));
  console.log(`depth ${depth}, workshop ${upgrades}, eye ${eye}, seed ${seed}, ${parts} workers, ${((Date.now() - began) / 1000).toFixed(0)} s`);
  report(parcels.flat());
} else {
  parentPort!.postMessage(work(workerData as Job));
}
