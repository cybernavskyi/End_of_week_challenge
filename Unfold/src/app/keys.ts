// Cutting from the keyboard (plans/T07-keyboard-and-hint.md): with the canvas focused, the arrow
// keys move a mark from edge to edge, Enter or Space cuts or rejoins the marked edge, Escape puts
// the mark away. The mark is the view's (View.markEdge); this module only says where it goes.
import { type View } from '../contracts';
import { type Store } from './store';
import { type Ui } from './ui';

export type KeyDirection = 'left' | 'right' | 'up' | 'down';

export type KeyAction =
  | { readonly type: 'move'; readonly direction: KeyDirection }
  | { readonly type: 'tap' }
  | { readonly type: 'clear' };

export interface KeyPress {
  readonly key: string;
  readonly ctrlKey?: boolean;
  readonly altKey?: boolean;
  readonly metaKey?: boolean;
  /** True when the key is being held down and this is a repeat. */
  readonly repeat?: boolean;
}

const MOVES: Readonly<Record<string, KeyDirection>> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
};

/**
 * What a key press on the canvas means, or null when it is not ours (the browser keeps it). A key
 * with Ctrl, Alt or the command key is never ours. A held arrow keeps moving; a held Enter or
 * Space acts once.
 */
export function keyAction(press: KeyPress): KeyAction | null {
  if (press.ctrlKey || press.altKey || press.metaKey) return null;
  const direction = Object.hasOwn(MOVES, press.key) ? MOVES[press.key] : undefined;
  if (direction) return { type: 'move', direction };
  if (press.key === 'Enter' || press.key === ' ' || press.key === 'Spacebar') return press.repeat ? null : { type: 'tap' };
  if (press.key === 'Escape') return press.repeat ? null : { type: 'clear' };
  return null;
}

const HOW = 'Arrow keys choose an edge. Enter cuts or rejoins it.';

export function mountKeys(canvas: HTMLCanvasElement, view: View, store: Store, ui: Ui): void {
  let marked: number | null = null;
  let markedSolid = store.get().solidId;
  let told = false;

  const mark = (edge: number | null): void => {
    marked = edge;
    markedSolid = store.get().solidId;
    view.markEdge(edge);
  };

  /** Put the mark on an edge in view near the middle, and say once how the keys work. */
  const begin = (): void => {
    mark(view.neighbourEdge(null, 'right'));
    if (!told) {
      told = true;
      ui.say(HOW, 'plain');
    }
  };

  canvas.addEventListener('focus', () => {
    // a click focuses the canvas too: the mark is for focus that came from the keyboard
    if (canvas.matches(':focus-visible')) begin();
  });

  canvas.addEventListener('blur', () => {
    if (marked !== null) mark(null);
  });

  canvas.addEventListener('keydown', (event) => {
    if (event.target !== canvas) return;
    const action = keyAction(event);
    if (!action) return;
    if (action.type === 'clear') {
      if (marked !== null) {
        mark(null);
        event.preventDefault();
      }
      return;
    }
    event.preventDefault();
    if (marked === null) {
      // focused by a click, or after Escape: the first key only brings the mark out
      begin();
      return;
    }
    if (action.type === 'move') {
      mark(view.neighbourEdge(marked, action.direction));
      return;
    }
    const edge = marked;
    const result = store.tapEdge(edge);
    ui.tapped(result);
    if (result === 'refused') view.flashEdge(edge);
  });

  // After any change (a cut that opens the net, another solid from the address) the mark stays on
  // its edge when that edge is still there to see, and moves to one in view when it is not.
  store.subscribe(() => {
    if (marked === null) return;
    const state = store.get();
    const gone = state.solidId !== markedSolid || marked >= store.derived().solid.edges.length || view.edgeScreenPosition(marked) === null;
    mark(gone ? view.neighbourEdge(null, 'right') : marked);
  });
}
