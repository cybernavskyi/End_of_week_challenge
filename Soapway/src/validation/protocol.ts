// What the page and its worker both know.

import type { Solution } from '../contracts';

/** Pins and boards of the brute-force section. */
export const BRUTE: readonly (readonly [pins: number, boards: number])[] = [[4, 20], [5, 20], [6, 10], [7, 2]];
export const COUNTS = [3, 4, 5, 6, 7, 8, 9] as const;
/** Boards per number of pins in one go of the experiment, sent in lots. */
export const ROUND = 100;

/** What one way of playing did on some boards. */
export interface Tally {
  best: number;
  /** sum of the excess lengths of the other nets, as shares of the best net */
  excess: number;
}

export type Reply =
  | { type: 'case'; index: number; net: Solution | null }
  | { type: 'brute'; row: number; boards: number; tried: number; worst: number }
  | { type: 'lot'; pins: number; boards: number; near: Tally; random: Tally }
  | { type: 'end'; of: 'proof' | 'round' };
