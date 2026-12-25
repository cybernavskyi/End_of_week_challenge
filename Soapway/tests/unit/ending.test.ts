import { describe, expect, it } from 'vitest';
import { type RunState } from '../../src/contracts';
import { dropped } from '../../src/app/ending';
import { bankRun, newMeta } from '../../src/core/meta';
import { chooseDoor, finishBoard, leave, newRun, next, takeCharm } from '../../src/core/run';

/** a run of perfect nets, stopped with the result of board number `board` on show */
function resultOf(board: number): RunState {
  let run = newRun({ ...newMeta(), bestStep: 12 }, 7, 0);
  for (let i = 0; i < 200; i++) {
    if (run.phase === 'result' && run.step === board) return run;
    if (run.phase === 'board') run = finishBoard(run, { length: 10, best: 10, pearlsJoined: 0 });
    else if (run.phase === 'result') run = next(run);
    else if (run.phase === 'charm') run = takeCharm(run, null);
    else if (run.phase === 'doors') run = chooseDoor(run, 0);
    else run = leave(run);
  }
  throw new Error('the run never got there');
}

describe('dropping a run', () => {
  it('is a win when the last board is finished, with everything a win brings', () => {
    const run = resultOf(12);
    expect(dropped(run).phase).toBe('won');
    expect(bankRun(newMeta(), dropped(run))).toMatchObject({ bank: run.earned, runs: 1, wins: 1, depthOpen: 1 });
  });
  it('is a loss anywhere before that, and keeps the pearls', () => {
    const run = resultOf(11);
    expect(dropped(run).phase).toBe('lost');
    expect(bankRun(newMeta(), dropped(run))).toMatchObject({ bank: run.earned, runs: 1, wins: 0, depthOpen: 0 });
    expect(dropped(next(run)).phase).toBe('lost');
  });
  it('leaves an ended run as it is', () => {
    const won = next(resultOf(12));
    expect(dropped(won)).toBe(won);
  });
});
