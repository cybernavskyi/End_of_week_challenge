// A first-visit hint (plans/T07-keyboard-and-hint.md): a visitor who does nothing for a moment
// sees one edge of the closed solid pulse, so "tap an edge" has something to point at. It stops
// for good at the first pointer or key input and at the first cut, and it never starts with
// reduced motion or on a page opened with cuts in its address.
import { type View } from '../contracts';
import { type Store } from './store';

const FIRST_MS = 2500;
const ON_MS = 450;
const OFF_MS = 350;
const PULSES = 3;
/** From the start of one run of pulses to the start of the next. */
const EVERY_MS = 7000;

export function mountHint(canvas: HTMLCanvasElement, view: View, store: Store): void {
  if (store.get().cuts.size > 0) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches) return;

  let timer = 0;
  let lit = false;
  let stopped = false;

  /** The mark is the keyboard's while the canvas has keyboard focus: then it is not ours to touch. */
  const keyboardHasIt = (): boolean => document.activeElement === canvas && canvas.matches(':focus-visible');

  const unlight = (): void => {
    if (!lit) return;
    lit = false;
    if (!keyboardHasIt()) view.markEdge(null);
  };

  const later = (run: () => void, ms: number): void => {
    timer = window.setTimeout(run, ms);
  };

  const pulse = (edge: number, left: number): void => {
    if (keyboardHasIt()) {
      later(start, EVERY_MS);
      return;
    }
    lit = true;
    view.markEdge(edge);
    later(() => {
      unlight();
      if (left > 1) later(() => pulse(edge, left - 1), OFF_MS);
      else later(start, EVERY_MS - PULSES * (ON_MS + OFF_MS) + OFF_MS);
    }, ON_MS);
  };

  function start(): void {
    const edge = reduced.matches || document.hidden || keyboardHasIt() ? null : view.neighbourEdge(null, 'right');
    if (edge === null) later(start, EVERY_MS);
    else pulse(edge, PULSES);
  }

  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    window.clearTimeout(timer);
    unlight();
    window.removeEventListener('pointerdown', stop, true);
    window.removeEventListener('keydown', stop, true);
    unsubscribe();
  };

  window.addEventListener('pointerdown', stop, true);
  window.addEventListener('keydown', stop, true);
  const unsubscribe = store.subscribe(() => {
    if (store.get().cuts.size > 0) stop();
  });
  later(start, FIRST_MS);
}
