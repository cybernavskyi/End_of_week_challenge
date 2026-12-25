import { type RunState } from '../contracts';
import { BOARDS_PER_RUN, next } from '../core/run';

/** How an unfinished run ends when it is dropped. With the last board already finished it is won, not lost. */
export function dropped(run: RunState): RunState {
  if (run.phase === 'won' || run.phase === 'lost') return run;
  if (run.phase === 'result' && run.step >= BOARDS_PER_RUN) return next(run);
  return { ...run, phase: 'lost', result: null };
}
