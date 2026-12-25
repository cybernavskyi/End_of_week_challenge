// The exact solver for the Bath, off the page's thread.
import { type Solution, type Thorn, type Vec2 } from '../../contracts';
import { solve } from '../../core/steiner';

export interface SolveJob {
  pins: Vec2[];
  thorns: Thorn[];
}

self.addEventListener('message', (e: MessageEvent<SolveJob>) => {
  const best: Solution | null = solve(e.data.pins, e.data.thorns);
  (self as unknown as Worker).postMessage(best);
});
