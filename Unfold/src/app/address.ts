// The page address holds the solid and its cuts: #s=<solid>&c=<cuts as a base-36 bit mask>.
// Pure functions; the store decides what to do with a decoded address.
import { type Cuts, type SolidId } from '../contracts';
import { getSolid, isConnected, isSolidId } from '../core';

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';

export function encodeCuts(cuts: Cuts): string {
  let mask = 0n;
  for (const e of cuts) mask |= 1n << BigInt(e);
  return mask.toString(36);
}

/** The cut edge ids in `text`, or null when it is not a base-36 number. */
export function decodeCuts(text: string): Set<number> | null {
  if (text.length === 0 || text.length > 40) return null;
  let mask = 0n;
  for (const ch of text.toLowerCase()) {
    const d = DIGITS.indexOf(ch);
    if (d < 0) return null;
    mask = mask * 36n + BigInt(d);
  }
  const cuts = new Set<number>();
  for (let e = 0; mask > 0n; e++, mask >>= 1n) if ((mask & 1n) === 1n) cuts.add(e);
  return cuts;
}

export function encodeAddress(solidId: SolidId, cuts: Cuts): string {
  return cuts.size === 0 ? `#s=${solidId}` : `#s=${solidId}&c=${encodeCuts(cuts)}`;
}

/**
 * The solid and cuts an address names, or null when it names none. Cuts that do not belong to
 * the solid, or that would leave it in pieces, are dropped: the solid comes back closed.
 */
export function decodeAddress(hash: string): { solidId: SolidId; cuts: Set<number> } | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const s = params.get('s');
  if (s === null || !isSolidId(s)) return null;
  const solid = getSolid(s);
  const c = params.get('c');
  if (c === null) return { solidId: s, cuts: new Set() };
  const cuts = decodeCuts(c);
  if (cuts === null) return { solidId: s, cuts: new Set() };
  for (const e of cuts) if (e >= solid.edges.length) return { solidId: s, cuts: new Set() };
  if (cuts.size > solid.vertices.length - 1 || !isConnected(solid, cuts)) return { solidId: s, cuts: new Set() };
  return { solidId: s, cuts };
}
