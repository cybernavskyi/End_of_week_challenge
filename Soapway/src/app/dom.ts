// The few lines of DOM help the interface needs.
export type Child = Node | string | null | false | undefined;
type Props = Record<string, string | number | boolean | null | undefined | ((e: Event) => void)>;

/** h('button', { class: 'x', onclick: f, 'aria-label': 'y' }, 'text') */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (typeof value === 'function') node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  node.append(...children.filter((c): c is Node | string => c !== null && c !== undefined && c !== false));
  return node;
}

/** One of our own SVG strings as an element. Never pass text that came from outside. */
export function svg(markup: string, className = 'icon'): HTMLElement {
  const span = h('span', { class: className, 'aria-hidden': 'true' });
  span.innerHTML = markup;
  return span;
}

/** textContent, written only when it changes */
export function put(node: Element, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

/** restart a CSS animation class */
export function kick(node: Element, className: string): void {
  node.classList.remove(className);
  void (node as HTMLElement).offsetWidth;
  node.classList.add(className);
}

const FOCUSABLE = 'button:not([disabled]), a[href], input, select, [tabindex]:not([tabindex="-1"])';
export const focusables = (root: ParentNode): HTMLElement[] =>
  [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((e) => e.offsetParent !== null);
