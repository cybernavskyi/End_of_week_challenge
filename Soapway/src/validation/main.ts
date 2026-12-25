import '@fontsource-variable/nunito/wght.css';
import './page.css';
import { CASES } from './cases';
import { drawBars, drawNet, type Bar, type Group } from './draw';
import { BRUTE, COUNTS, ROUND, type Reply, type Tally } from './protocol';

declare global {
  interface Window {
    /** for the smoke test: sections 1 and 2 are finished, and how many of their checks failed */
    __validation: { done: boolean; failed: number };
  }
}

/** The solver promises this much, as a share of the length. */
const TOLERANCE = 1e-6;

const $ = (id: string) => document.getElementById(id)!;
const whole = new Intl.NumberFormat('en');
const status = { done: false, failed: 0 };
window.__validation = status;

function make(tag: string, text = '', className = ''): HTMLElement {
  const e = document.createElement(tag);
  e.textContent = text;
  if (className) e.className = className;
  return e;
}

function verdict(id: string, text: string, ok = true): void {
  $(id).textContent = text;
  $(id).classList.toggle('bad', !ok);
}

/** Tiny numbers without exponents: `digits` places, or less than the last of them. */
const tiny = (d: number, digits: number) => (d < 10 ** -digits ? `<\u00a0${(10 ** -digits).toFixed(digits)}` : d.toFixed(digits));

// ---------------------------------------------------------------- 1. known answers

let known = 0;
let agreed = 0;

function showCase({ index, net }: Extract<Reply, { type: 'case' }>): void {
  const c = CASES[index]!;
  const off = net ? Math.abs(net.length - c.length) : Infinity;
  known++;
  if (off <= TOLERANCE * c.length) agreed++;
  else status.failed++;
  const li = make('li', '', 'fresh');
  if (net) li.append(drawNet(net, `The solver’s net for: ${c.name}`));
  const dl = make('dl');
  for (const [name, value] of [
    ['Known', c.length.toFixed(7)],
    ['Solver', net ? net.length.toFixed(7) : 'no net'],
    ['Difference', net ? tiny(off, 9) : 'none to give'],
  ] as const) dl.append(make('dt', name), make('dd', value));
  li.append(make('h3', c.name), make('p', `Length ${c.formula}`), make('p', c.source), dl);
  $('cases').append(li);
  const all = agreed === known;
  if (known === CASES.length) verdict('v-known', `${agreed} of ${known} known lengths agree to one part in a million.${all ? '' : ' That should not happen.'}`, all);
}

// ---------------------------------------------------------------- 2. every arrangement

const rows = BRUTE.map(([n, boards]) => {
  const tr = make('tr');
  let ways = 1;
  for (let k = 3; k <= 2 * n - 5; k += 2) ways *= k;
  const cells = [String(n), whole.format(ways), `0 of ${boards}`, '0', ''].map((t) => make('td', t));
  tr.append(...cells);
  $('brute').append(tr);
  return { cells, tried: 0, boards: 0, worst: 0 };
});

function showBrute(r: Extract<Reply, { type: 'brute' }>): void {
  const row = rows[r.row]!;
  Object.assign(row, { tried: r.tried, boards: r.boards, worst: r.worst });
  row.cells[2]!.textContent = `${r.boards} of ${BRUTE[r.row]![1]}`;
  row.cells[3]!.textContent = whole.format(r.tried);
  row.cells[4]!.textContent = tiny(r.worst * 1e6, 3);
}

function endProof(): void {
  const boards = rows.reduce((s, r) => s + r.boards, 0);
  const tried = rows.reduce((s, r) => s + r.tried, 0);
  const bad = rows.filter((r) => !(r.worst <= TOLERANCE)).length;
  status.failed += bad;
  verdict('v-brute', bad
    ? `The solver and the slow search disagree for ${bad} of ${rows.length} numbers of pins. That should not happen.`
    : `On all ${boards} boards the solver’s net is as short as the best of all ${whole.format(tried)} ways tried, to one part in a million.`, !bad);
  verdict('v-soap', 'Counting…');
  status.done = true;
}

// ---------------------------------------------------------------- 3. soap by itself

interface Count {
  boards: number;
  near: Tally;
  random: Tally;
}
const counts = new Map<number, Count>(COUNTS.map((n) => [n, { boards: 0, near: { best: 0, excess: 0 }, random: { best: 0, excess: 0 } }]));
const NAMES = { near: 'nearest first', random: 'any order' } as const;
const KINDS = ['near', 'random'] as const;

/** Wilson's 95% interval for a share, in per cent. */
function interval(hits: number, n: number): [number, number] {
  const z = 1.96;
  const p = hits / n;
  const mid = (p + (z * z) / (2 * n)) / (1 + (z * z) / n);
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / (1 + (z * z) / n);
  return [100 * Math.max(0, mid - half), 100 * Math.min(1, mid + half)];
}
const share = (c: Count, k: 'near' | 'random') => (c.boards ? (100 * c[k].best) / c.boards : 0);
/** mean excess of the nets that are not the best, in per cent; null if every net is the best */
const longer = (c: Count, k: 'near' | 'random') => (c.boards > c[k].best ? (100 * c[k].excess) / (c.boards - c[k].best) : null);

function charts(): void {
  const each = Math.min(...[...counts.values()].map((c) => c.boards));
  const axis = `Number of pins${each ? ` (n = ${whole.format(each)} boards for each)` : ''}`;
  const group = (bar: (c: Count, k: 'near' | 'random') => Omit<Bar, 'kind' | 'name'>): Group[] =>
    [...counts].map(([n, c]) => ({ label: String(n), bars: KINDS.map((kind) => ({ kind, name: NAMES[kind], ...bar(c, kind) })) }));
  drawBars($('c-share'), group((c, k) => ({ value: share(c, k), ...(c.boards ? { range: interval(c[k].best, c.boards) } : {}) })), {
    top: 100, step: 25, digits: 0, axis, label: 'Bar chart: share of nets that are the shortest possible, by number of pins. The numbers are in the table below.',
  });
  const most = Math.max(1, ...[...counts.values()].flatMap((c) => KINDS.map((k) => longer(c, k) ?? 0)));
  const step = most > 10 ? 5 : most > 4 ? 2 : 1;
  drawBars($('c-over'), group((c, k) => ({ value: longer(c, k) })), {
    top: Math.ceil(most / step) * step, step, digits: 1, axis, label: 'Bar chart: average extra length of the nets that are not the shortest, by number of pins. The numbers are in the table below.',
  });
  $('numbers').replaceChildren(...[...counts].map(([n, c]) => {
    const tr = make('tr');
    tr.append(...[String(n), whole.format(c.boards), ...KINDS.map((k) => share(c, k).toFixed(0)), ...KINDS.map((k) => longer(c, k)?.toFixed(1) ?? '–')].map((t) => make('td', t)));
    return tr;
  }));
}

function showLot(r: Extract<Reply, { type: 'lot' }>): void {
  const c = counts.get(r.pins)!;
  c.boards += r.boards;
  for (const k of KINDS) {
    c[k].best += r[k].best;
    c[k].excess += r[k].excess;
  }
  charts();
}

function endRound(): void {
  const last = COUNTS[COUNTS.length - 1]!;
  const c = counts.get(last)!;
  const boards = [...counts.values()].reduce((s, q) => s + q.boards, 0);
  verdict('v-soap', `With ${last} pins, joining nearest first finds the shortest net on ${share(c, 'near').toFixed(0)}% of boards, any order on ${share(c, 'random').toFixed(0)}%. ` +
    `(${whole.format(boards)} boards in all, ${whole.format(c.boards)} of them with ${last} pins.)`);
  const more = $('more') as HTMLButtonElement;
  more.disabled = false;
  more.textContent = `Run ${ROUND} more for each`;
}

// ---------------------------------------------------------------- the worker

const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
let round = 0;

worker.addEventListener('message', ({ data }: MessageEvent<Reply>) => {
  if (data.type === 'case') showCase(data);
  else if (data.type === 'brute') showBrute(data);
  else if (data.type === 'lot') showLot(data);
  else if (data.of === 'proof') endProof();
  else endRound();
});
worker.addEventListener('error', () => {
  if (!status.done) {
    status.failed++;
    status.done = true;
  }
  for (const id of ['v-known', 'v-brute', 'v-soap']) if (/^(Working|Waiting|Counting)/.test($(id).textContent)) verdict(id, 'The computing stopped with an error. Reload the page to try again.', false);
});
$('more').addEventListener('click', () => {
  const more = $('more') as HTMLButtonElement;
  more.disabled = true;
  more.textContent = 'Counting…';
  worker.postMessage(++round);
});

charts();
let width = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth !== width) charts();
  width = window.innerWidth;
});
worker.postMessage(round);
