// What stands on the tray of the Bath: limits, spacing, the ready-made trays and the form a tray takes in an address.
import type { Vec2 } from '../../contracts';

export interface Tray {
  pins: Vec2[];
  thorns: Vec2[];
}

type Kind = 'pin' | 'thorn';

export const MAX_PINS = 10;
export const MAX_THORNS = 4;
export const THORN_R = 0.55;
/** things stay this close to the middle, in both directions */
export const EDGE = 4.6;
/** links are held to a little less than the full distances, because places in them are rounded */
const SLOP = 0.05;

/** steps per board unit in an address; also the grid that things settle on, so that a link gives the very same tray */
const GRID = 120;
const HALF = 5;
const TOP = 2 * HALF * GRID;

// + 0 turns -0 into 0
const round = (v: number): number => Math.round(v * GRID) / GRID + 0;
export const snap = (p: Vec2): Vec2 => ({ x: round(p.x), y: round(p.y) });
const clamp = (v: number): number => Math.max(-EDGE, Math.min(EDGE, v));
export const inside = (p: Vec2): Vec2 => ({ x: clamp(p.x), y: clamp(p.y) });

/** smallest distance between two centres */
const gapOf = (a: Kind, b: Kind): number => (a !== b ? THORN_R + 0.35 : a === 'pin' ? 0.75 : THORN_R * 2 + 0.05);

const things = (tray: Tray): { q: Vec2; kind: Kind }[] => [
  ...tray.pins.map((q) => ({ q, kind: 'pin' as const })),
  ...tray.thorns.map((q) => ({ q, kind: 'thorn' as const })),
];

/** The nearest free place for a thing dropped at p, or null if it is too crowded there. `tray` is without the thing itself. */
export function roomAt(p: Vec2, kind: Kind, tray: Tray): Vec2 | null {
  const all = things(tray);
  let at = inside(p);
  for (let pass = 0; pass < 12; pass++) {
    let moved = false;
    for (const other of all) {
      const gap = gapOf(kind, other.kind);
      const d = Math.hypot(at.x - other.q.x, at.y - other.q.y);
      if (d >= gap - 1e-6) continue;
      const [ux, uy] = d > 1e-6 ? [(at.x - other.q.x) / d, (at.y - other.q.y) / d] : [0, 1];
      at = inside({ x: other.q.x + ux * gap, y: other.q.y + uy * gap });
      moved = true;
    }
    if (!moved) return at;
  }
  return null;
}

function spaced(tray: Tray): boolean {
  const all = things(tray);
  return all.every((a, i) => all.slice(i + 1).every((b) => Math.hypot(a.q.x - b.q.x, a.q.y - b.q.y) >= gapOf(a.kind, b.kind) - SLOP));
}

// ---------------------------------------------------------------- the address

const pack = (v: number): string => Math.round((v + HALF) * GRID).toString(36).padStart(2, '0');
const CODE = /^1((?:[0-9a-z]{4})*)(?:-((?:[0-9a-z]{4})+))?$/;

/** '1', then four signs for each pin, then '-' and four for each thorn */
export function encode(tray: Tray): string {
  const list = (points: readonly Vec2[]): string => points.map((p) => pack(p.x) + pack(p.y)).join('');
  return `1${list(tray.pins)}${tray.thorns.length ? `-${list(tray.thorns)}` : ''}`;
}

/** null for anything that encode() would not write */
export function decode(code: string): Tray | null {
  const m = CODE.exec(code);
  if (!m) return null;
  const read = (s: string): Vec2[] | null => {
    const out: Vec2[] = [];
    for (let i = 0; i < s.length; i += 4) {
      const [x, y] = [parseInt(s.slice(i, i + 2), 36), parseInt(s.slice(i + 2, i + 4), 36)];
      if (x > TOP || y > TOP) return null;
      const p = snap({ x: x / GRID - HALF, y: y / GRID - HALF });
      if (Math.max(Math.abs(p.x), Math.abs(p.y)) > EDGE + 1e-6) return null;
      out.push(p);
    }
    return out;
  };
  const pins = read(m[1]!);
  const thorns = read(m[2] ?? '');
  if (!pins || !thorns || pins.length > MAX_PINS || thorns.length > MAX_THORNS) return null;
  const tray = { pins, thorns };
  return spaced(tray) ? tray : null;
}

/** undefined: the address says nothing about a tray; null: it does, but the link is broken */
export function trayInHash(hash: string): Tray | null | undefined {
  const m = /(?:^#|&)bath=([^&]*)(?:&|$)/.exec(hash);
  return m ? decode(m[1]!) : undefined;
}

// ---------------------------------------------------------------- ready-made trays

export type PresetId = 'square' | 'pentagon' | 'hexagon' | 'ladder' | 'triangle' | 'random' | 'empty';
export const PRESETS: readonly PresetId[] = ['square', 'pentagon', 'hexagon', 'ladder', 'triangle', 'random', 'empty'];

const ring = (n: number, r: number, turn = 0, y = 0): Vec2[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * (i + turn)) / n;
    return snap({ x: r * Math.sin(a), y: r * Math.cos(a) + y });
  });

export function preset(id: PresetId, random: () => number = Math.random): Tray {
  switch (id) {
    case 'square':
      return { pins: ring(4, 4.5, 0.5), thorns: [] };
    case 'pentagon':
      return { pins: ring(5, 4.2, 0, -0.35), thorns: [] };
    case 'hexagon':
      return { pins: [...ring(6, 4.2), { x: 0, y: 0 }], thorns: [] };
    case 'ladder':
      return { pins: [-3.9, -1.3, 1.3, 3.9].flatMap((x) => [snap({ x, y: 1.3 }), snap({ x, y: -1.3 })]), thorns: [] };
    case 'triangle':
      // ten pins as in bowling: here the hasty net is 4.5% too long
      return { pins: [0, 1, 2, 3].flatMap((row) => Array.from({ length: row + 1 }, (_, i) => snap({ x: (i - row / 2) * 3, y: 3.3 - row * 2.6 }))), thorns: [] };
    case 'random':
      return scatter(random);
    case 'empty':
      return { pins: [], thorns: [] };
  }
}

/** 5 to 9 pins and up to 2 thorns, well apart */
function scatter(random: () => number): Tray {
  const tray: Tray = { pins: [], thorns: [] };
  const want = 5 + Math.floor(random() * 5);
  const sharp = Math.floor(random() * 3);
  const spot = (reach: number): Vec2 => snap({ x: (random() * 2 - 1) * reach, y: (random() * 2 - 1) * reach });
  const clear = (p: Vec2, d: number): boolean => things(tray).every(({ q }) => Math.hypot(p.x - q.x, p.y - q.y) >= d);
  for (let i = 0; i < 400 && tray.pins.length < want; i++) {
    const p = spot(4.4);
    if (clear(p, 1.7)) tray.pins.push(p);
  }
  for (let i = 0; i < 60 && tray.thorns.length < sharp; i++) {
    const p = spot(3);
    if (clear(p, 1.5)) tray.thorns.push(p);
  }
  return tray;
}
