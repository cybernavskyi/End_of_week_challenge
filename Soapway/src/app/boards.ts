// Boards by spec: made off the main thread, remembered, and made here if the worker cannot run.
import { type Board, type BoardSpec } from '../contracts';
import { makeBoard } from '../core/board';
import type { BoardReply } from './worker';

interface Job {
  id: number;
  key: string;
  spec: BoardSpec;
  done: (b: Board) => void;
  fail: (e: unknown) => void;
}

const KEEP = 12;
const cache = new Map<string, Promise<Board>>();
/** The queue stays on the page and the worker gets one job at a time, so that a board that is wanted now can go first. */
const queue: Job[] = [];
let current: Job | null = null;
let worker: Worker | null = null;
let broken = false;
let nextId = 1;

function finish(job: Job, board: Board | null): void {
  current = null;
  try {
    job.done(board ?? makeBoard(job.spec));
  } catch (error) {
    job.fail(error);
  }
  pump();
}

function giveUp(): void {
  broken = true;
  worker?.terminate();
  worker = null;
  if (current) finish(current, null);
}

function getWorker(): Worker | null {
  if (worker || broken) return worker;
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('message', (e: MessageEvent<BoardReply>) => {
      if (current?.id === e.data.id) finish(current, e.data.board);
    });
    worker.addEventListener('error', giveUp);
  } catch {
    broken = true;
    worker = null;
  }
  return worker;
}

function pump(): void {
  if (current) return;
  const job = queue.shift();
  if (!job) return;
  current = job;
  const w = getWorker();
  if (w) w.postMessage({ id: job.id, spec: job.spec });
  // without a worker: one board per turn of the event loop, so the page can breathe in between
  else window.setTimeout(() => finish(job, null));
}

/** `now`: the player is waiting for this one, so it goes before the guesses */
export function getBoard(spec: BoardSpec, now = false): Promise<Board> {
  const key = JSON.stringify(spec);
  let board = cache.get(key);
  if (board) {
    cache.delete(key);
    cache.set(key, board);
    const at = now ? queue.findIndex((job) => job.key === key) : -1;
    if (at > 0) queue.unshift(...queue.splice(at, 1));
    return board;
  }
  board = new Promise<Board>((done, fail) => {
    const job = { id: nextId++, key, spec, done, fail };
    if (now) queue.unshift(job);
    else queue.push(job);
  });
  board.catch(() => cache.delete(key));
  cache.set(key, board);
  for (const old of cache.keys()) {
    if (cache.size <= KEEP) break;
    cache.delete(old);
  }
  pump();
  return board;
}

export function prefetch(specs: readonly (BoardSpec | null)[]): void {
  for (const spec of specs) if (spec) getBoard(spec).catch(() => undefined);
}
