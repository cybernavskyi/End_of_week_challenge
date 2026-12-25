import { afterEach, expect, it, vi } from 'vitest';
import { type BoardSpec } from '../../src/contracts';

const spec = (seed: number): BoardSpec => ({ seed, kind: 'plain', pins: 3, thorns: 0, pearls: 0, minGap: 0 });

afterEach(() => vi.unstubAllGlobals());

it('gives the worker one board at a time, and the one the player waits for goes first', async () => {
  const sent: { id: number; spec: BoardSpec }[] = [];
  let answer: (e: { data: unknown }) => void = () => undefined;
  vi.stubGlobal('self', { location: { href: 'http://localhost/' } });
  vi.stubGlobal('Worker', class {
    addEventListener(type: string, f: typeof answer): void {
      if (type === 'message') answer = f;
    }
    postMessage(m: { id: number; spec: BoardSpec }): void {
      sent.push(m);
    }
  });
  const { getBoard, prefetch } = await import('../../src/app/boards');
  prefetch([spec(1), spec(2), spec(3), spec(4)]);
  expect(sent.map((m) => m.spec.seed)).toEqual([1]);

  const wanted = getBoard(spec(4), true);
  answer({ data: { id: sent[0]!.id, board: null } });
  expect(sent.map((m) => m.spec.seed)).toEqual([1, 4]);
  answer({ data: { id: sent[1]!.id, board: null } });
  expect((await wanted).pins).toHaveLength(3);
  expect(sent.map((m) => m.spec.seed)).toEqual([1, 4, 2]);
});
