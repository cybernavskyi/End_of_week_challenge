// A modal: everything under it is inert, Tab stays inside, Escape closes it, focus goes back where it was.
import { focusables, h, svg, type Child } from '../dom';
import { t } from '../i18n';
import { ui } from '../icons';

interface Open {
  veil: HTMLElement;
  close: () => void;
}
const stack: Open[] = [];
let serial = 0;

function refreshInert(): void {
  const all = [document.getElementById('stage')!, ...stack.map((o) => o.veil)];
  all.forEach((el, i) => (el.inert = i < all.length - 1));
}

let afterLast: () => void = () => undefined;
/** called when the last dialog has closed and focus is back where it was */
export function onDialogsClosed(then: () => void): void {
  afterLast = then;
}

export const dialogOpen = (): boolean => stack.length > 0;
export function closeDialogs(): void {
  while (stack.length) stack[stack.length - 1]!.close();
}

export function openDialog(o: { title: string; wide?: boolean; onClose?: () => void; body: (close: () => void) => Child[] }): () => void {
  const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const id = `dialog-${++serial}`;
  let done = false;
  const close = (): void => {
    if (done) return;
    done = true;
    const at = stack.indexOf(entry);
    if (at >= 0) stack.splice(at, 1);
    veil.remove();
    refreshInert();
    o.onClose?.();
    if (back?.isConnected) back.focus({ preventScroll: true });
    if (!stack.length) afterLast();
  };
  const box = h(
    'div',
    { class: `dialog${o.wide ? ' wide' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': id, tabindex: -1 },
    h('div', { class: 'dialog-head' }, h('h2', { id }, o.title), h('button', { class: 'round', type: 'button', 'aria-label': t().close, onclick: close }, svg(ui.close))),
    h('div', { class: 'dialog-body' }, ...o.body(close)),
  );
  const veil = h('div', { class: 'veil' }, box);
  veil.addEventListener('pointerdown', (e) => {
    if (e.target === veil) close();
  });
  veil.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    } else if (e.key === 'Tab') {
      const all = focusables(box);
      const first = all[0];
      const last = all[all.length - 1];
      if (!first || !last) return e.preventDefault();
      const here = document.activeElement;
      if (e.shiftKey && (here === first || here === box)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && here === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
  const entry: Open = { veil, close };
  stack.push(entry);
  document.getElementById('app')!.append(veil);
  refreshInert();
  box.focus({ preventScroll: true });
  return close;
}
