import { type Board, type BoardSpec } from '../contracts';
import { makeBoard } from '../core/board';

export interface BoardReply {
  id: number;
  board: Board | null;
}

self.addEventListener('message', (e: MessageEvent<{ id: number; spec: BoardSpec }>) => {
  let board: Board | null = null;
  try {
    board = makeBoard(e.data.spec);
  } catch (error) {
    console.error(error);
  }
  (self as unknown as Worker).postMessage({ id: e.data.id, board } satisfies BoardReply);
});
