// The Bath: a free tray for playing with the real thing. Pins and thorns come, go and move, films cost nothing, and the
// shortest net can be had for the asking. It lives inside `host`, listens on `canvas`, and leaves nothing behind.
import './bath.css';
import { type Anchor, type NetEvent, type Solution, type ViewApi } from '../../contracts';
import { h, put, svg } from '../dom';
import { ui } from '../icons';
import { type SoundName } from '../sound';
import { Hands, type Thing } from './hands';
import { linkIcon, thumb, toolIcon } from './icons';
import { Soap } from './soap';
import { type Lang, TEXT, type Tool } from './text';
import { encode, MAX_PINS, MAX_THORNS, preset, PRESETS, type PresetId, roomAt, snap, type Tray, trayInHash } from './tray';
import { type SolveJob } from './worker';

export { trayInHash } from './tray';

export interface BathOptions {
  view: ViewApi;
  host: HTMLElement;
  canvas: HTMLCanvasElement;
  lang: Lang;
  reduced: boolean;
  play: (name: SoundName) => void;
  onClose: () => void;
}

export interface Bath {
  /** once per animation frame, seconds; draws the view */
  frame(dt: number): void;
  /** after the window changed its size */
  relayout(): void;
  close(): void;
}

const TOOLS: readonly Tool[] = ['soap', 'pins', 'thorns'];
/** a net this little above the best is the best: the soap stops a hair before its rest point */
const SAME = 0.0005;
const GIVE_UP = 15_000;
const NOTE = 3.5;
const HUSH = 1;
/** seconds between the films of the hasty net, and how long the gold net takes to come or go */
const HASTY = 0.13;
const FADE = 0.45;

export function openBath(o: BathOptions): Bath {
  const { view, canvas, play } = o;
  const text = TEXT[o.lang];
  const quit = new AbortController();
  const { signal } = quit;
  const fixed = (digits: number): Intl.NumberFormat => new Intl.NumberFormat(o.lang, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const [two, one] = [fixed(2), fixed(1)];
  const num = (v: number): string => two.format(v);
  const share = (v: number): string => `${one.format(Math.max(v * 100, 0.1))}${o.lang === 'en' ? '%' : '\u00a0%'}`;

  let soap = new Soap({ pins: [], thorns: [] }, 0);
  let tool: Tool = 'soap';
  let closed = false;
  let seed = 0;

  // ---- the gold net
  let best: Solution | null = null;
  let ghost: Solution | null = null;
  let amount = 0;
  let worker: Worker | null = null;
  let giveUp = 0;

  // ---- what is said
  let note: { text: string; left: number } | null = null;
  let untold = false;
  /** seconds before the lengths may be read out over the last words */
  let hush = 0;
  let hasty: { tried: Map<string, number>; wait: number } | null = null;

  // ------------------------------------------------------------ the interface

  const live = h('p', { class: 'sr-only', role: 'status', 'aria-live': 'polite' });
  const keys = h('p', { class: 'sr-only', id: 'bath-keys' }, text.keys);
  const heading = h('h2', { tabindex: -1 }, text.title);
  const hint = h('p', { class: 'bath-hint' });
  const yours = h('b', { class: 'num' });
  const shortest = h('b', { class: 'num' });
  const more = h('b', { class: 'num' });
  const bestCell = h('div', { class: 'bath-cell bath-gold' }, h('span', { class: 'label' }, text.best), shortest);
  const moreCell = h('div', { class: 'bath-cell' }, h('span', { class: 'label' }, text.more), more);
  const verdict = h('p', { class: 'bath-verdict' });
  const copyWord = h('span', {}, text.copy);
  const copy = h('button', { class: 'btn quiet small bath-copy', type: 'button', onclick: () => void copyLink() }, svg(linkIcon), copyWord);
  const show = h('button', { class: 'btn small bath-show', type: 'button', onclick: () => toggleBest() });
  const counts: Record<Tool, HTMLElement | null> = { soap: null, pins: h('small', { class: 'num' }), thorns: h('small', { class: 'num' }) };
  const toolButtons = TOOLS.map((id) =>
    h('button', { class: 'bath-tool', type: 'button', 'aria-pressed': 'false', onclick: () => pick(id) }, svg(toolIcon[id]), h('span', { class: 'bath-name' }, text.tool[id], counts[id])),
  );
  const left = h(
    'section',
    { class: 'bath-side bath-a' },
    h('div', { class: 'bath-head' }, h('button', { class: 'round', type: 'button', 'aria-label': text.close, onclick: leave }, svg(ui.close)), heading),
    h('div', { class: 'bath-reading' }, h('div', { class: 'bath-cell' }, h('span', { class: 'label' }, text.yours), yours), bestCell, moreCell, verdict),
    copy,
  );
  const right = h(
    'section',
    { class: 'bath-side bath-b' },
    h('div', { class: 'bath-tools', role: 'group', 'aria-label': text.tools }, ...toolButtons),
    hint,
    h('h3', { id: 'bath-trays' }, text.trays),
    h(
      'div',
      { class: 'bath-trays', role: 'group', 'aria-labelledby': 'bath-trays' },
      ...PRESETS.map((id) =>
        h('button', { class: 'bath-tray', type: 'button', 'aria-label': text.tray[id], title: text.tray[id], onclick: () => ready(id) }, svg(thumb(id))),
      ),
    ),
    h('div', { class: 'bath-acts' }, h('button', { class: 'btn quiet small', type: 'button', onclick: findNet }, text.hasty), show),
  );
  const root = h('div', { class: 'bath-room' }, left, right, live, keys);
  o.host.append(root);
  canvas.setAttribute('aria-describedby', 'bath-keys');
  root.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      leave();
    },
    { signal },
  );

  const say = (words: string): void => {
    hush = HUSH;
    // the same words twice are read twice
    live.textContent = live.textContent === words ? `${words}\u00a0` : words;
  };
  /** a word that stands in for the hint for a while */
  const tell = (words: string, refused = true): void => {
    note = { text: words, left: NOTE };
    say(words);
    if (refused) play('refuse');
  };

  const hands = new Hands(
    canvas,
    view,
    {
      soap: () => soap,
      tool: () => tool,
      grabbed: () => play('grab'),
      draw(from, to) {
        stop();
        const made = soap.net.draw(from, to);
        if (!made.ok) return play('refuse');
        play(made.ring ? 'swap' : 'join');
        view.burst('join', to.type === 'pin' ? soap.pin(to.pin) : to);
        changed();
      },
      pop(film) {
        stop();
        if (soap.net.pop(film)) changed();
      },
      thornInWay: () => tell(text.thornInWay),
      add,
      remove,
      moving() {
        stop();
        changed();
      },
      placed(what) {
        settleAt(what);
        play('tap');
        keepAddress();
      },
      say: (what) => {
        const s = text.say;
        if (what === 'started') say(s.started);
        else if (what === 'dropped') say(s.dropped);
        else if (what === 'heldPin') say(s.held.pin);
        else if (what === 'heldThorn') say(s.held.thorn);
        else if ('kind' in what) say(s.spot(what.kind, one.format(what.x), one.format(what.y)));
        else say(anchorWords(what));
      },
      leave,
    },
    signal,
  );

  function anchorWords(a: Anchor): string {
    return a.type === 'film' ? text.say.film : text.say.pin(soap.slots.indexOf(a.pin) + 1, soap.slots.length);
  }

  // ------------------------------------------------------------ the tray

  function load(tray: Tray): void {
    stop();
    hands.reset();
    forget(true);
    soap = new Soap(tray, ++seed);
    view.setBoard(soap.board);
    note = null;
    untold = false;
    if (!tray.pins.length && tool === 'soap') pick('pins', true);
  }

  function ready(id: PresetId): void {
    play('door');
    load(preset(id));
    if (id !== 'empty') pick('soap', true);
    say(text.tray[id]);
    keepAddress();
  }

  function pick(id: Tool, silent = false): void {
    tool = id;
    hands.reset();
    note = null;
    TOOLS.forEach((t, i) => toolButtons[i]!.setAttribute('aria-pressed', String(t === id)));
    if (!silent) {
      play('tap');
      say(text.hint[id]);
    }
  }

  function add(kind: Thing['kind'], p: { x: number; y: number }): void {
    const count = kind === 'pin' ? soap.slots.length : soap.thorns.length;
    if (count >= (kind === 'pin' ? MAX_PINS : MAX_THORNS)) return tell(text.full[kind]);
    const free = roomAt(p, kind, soap.tray());
    if (!free) return tell(text.crowded);
    stop();
    const at = snap(free);
    if (kind === 'pin') {
      const slot = soap.addPin(at)!;
      soap.catchFilm(slot);
    } else soap.addThorn(at);
    view.setBoard(soap.board, false);
    view.burst('join', at);
    play('set');
    say(text.say.added[kind]);
    changed();
    keepAddress();
  }

  function remove(what: Thing): void {
    stop();
    const at = what.kind === 'pin' ? soap.pin(what.at) : { ...soap.thorns[what.at]! };
    if (what.kind === 'pin') soap.removePin(what.at);
    else soap.removeThorn(what.at);
    view.setBoard(soap.board, false);
    view.burst('pop', at);
    play('pop');
    say(text.say.removed[what.kind]);
    changed();
    keepAddress();
  }

  /** a thing that was let go comes to rest on the grid of the address, on the tray, clear of the others */
  function settleAt({ kind, at }: Thing): void {
    const now = kind === 'pin' ? soap.pin(at) : soap.thorns[at]!;
    const free = roomAt(now, kind, soap.tray(kind === 'pin' ? { pin: at } : { thorn: at }));
    const to = snap(free ?? now);
    if (kind === 'pin') {
      soap.movePin(at, to);
      if (soap.catchFilm(at)) play('join');
    } else soap.moveThorn(at, to);
    view.setBoard(soap.board, false);
  }

  // ------------------------------------------------------------ the address

  function keepAddress(): void {
    history.replaceState(history.state, '', `${location.pathname}${location.search}#bath=${encode(soap.tray())}`);
  }
  function fromAddress(): boolean {
    const tray = trayInHash(location.hash);
    if (tray === undefined) return false;
    load(tray ?? { pins: [], thorns: [] });
    if (!tray) {
      tell(text.broken, false);
      note!.left = 8;
    }
    return true;
  }
  window.addEventListener('hashchange', () => void fromAddress(), { signal });

  let copyTimer = 0;
  async function copyLink(): Promise<void> {
    keepAddress();
    let done = true;
    try {
      await navigator.clipboard.writeText(location.href);
    } catch {
      done = false;
    }
    if (closed) return;
    if (!done) return tell(text.notCopied);
    play('buy');
    say(text.copied);
    put(copyWord, text.copied);
    copy.classList.add('done');
    note = { text: text.copied, left: NOTE };
    window.clearTimeout(copyTimer);
    copyTimer = window.setTimeout(() => {
      put(copyWord, text.copy);
      copy.classList.remove('done');
    }, 2500);
  }

  // ------------------------------------------------------------ the shortest net

  /** pins or films are not what they were: the answer no longer belongs to them */
  function changed(): void {
    untold = true;
    note = null;
    forget(false);
  }
  function forget(now: boolean): void {
    best = null;
    if (now) {
      ghost = null;
      amount = 0;
    }
    worker?.terminate();
    worker = null;
    window.clearTimeout(giveUp);
  }

  function toggleBest(): void {
    if (best || worker) {
      play('tap');
      return forget(false);
    }
    if (soap.slots.length < 2) return tell(text.fewPins);
    play('tap');
    say(text.counting);
    const mine = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker = mine;
    const fail = (words: string): void => {
      if (worker !== mine) return;
      forget(false);
      tell(words);
    };
    mine.addEventListener('error', () => fail(text.tooLong));
    mine.addEventListener('message', (e: MessageEvent<Solution | null>) => {
      if (worker !== mine) return;
      if (!e.data) return fail(text.noNet);
      forget(false);
      best = ghost = e.data;
      amount = 0;
      untold = true;
      const win = isBest();
      play(win ? 'perfect' : 'charm');
      if (win) view.burst('perfect', { x: 0, y: 0 });
    });
    giveUp = window.setTimeout(() => fail(text.tooLong), GIVE_UP);
    const { pins, thorns } = soap.tray();
    mine.postMessage({ pins, thorns: thorns.map((p, i) => ({ ...p, r: soap.thorns[i]!.r })) } satisfies SolveJob);
  }

  const joined = (): boolean => soap.net.connected && soap.slots.length > 1;
  const over = (): number => (best && best.length > 0 ? soap.net.length / best.length - 1 : 0);
  const isBest = (): boolean => best !== null && joined() && soap.net.settled && over() < SAME;

  // ------------------------------------------------------------ the hasty net

  function stop(): void {
    hasty = null;
  }
  function findNet(): void {
    if (soap.slots.length < 2) return tell(text.fewPins);
    hands.cancel();
    const { films } = soap.net.snapshot;
    for (const f of films) {
      const [a, b] = soap.ends(f.id)!;
      view.burst('pop', { ...a }, { ...b });
    }
    play(films.length ? 'pop' : 'tap');
    soap.net.clear();
    changed();
    hasty = { tried: new Map(), wait: films.length ? HASTY : 0 };
  }
  function hurry(dt: number): void {
    while (hasty) {
      hasty.wait -= dt;
      if (!o.reduced && hasty.wait > 0) return;
      if (soap.pieces().length < 2) {
        // thorns may still burst something on the way to rest
        if (o.reduced) effects(soap.net.settle());
        if (soap.pieces().length < 2) {
          if (soap.net.settled) stop();
          return;
        }
      }
      if (!soap.hasty(hasty.tried)) {
        if (!soap.net.settled) return;
        stop();
        return tell(text.noHasty);
      }
      changed();
      play('join');
      hasty.wait = HASTY;
      if (!o.reduced) return;
    }
  }

  // ------------------------------------------------------------ every frame

  function effects(events: readonly NetEvent[]): void {
    for (const e of events) {
      if (e.type === 'pop') {
        view.burst(e.cause === 'thorn' ? 'thorn' : 'pop', e.a, e.b);
        play(e.cause === 'thorn' ? 'thorn' : 'pop');
      } else {
        view.burst(e.type, e.at);
        play(e.type);
      }
    }
  }

  function describe(): string {
    const l = num(soap.net.length);
    if (!best) return text.say.length(l, joined());
    if (!joined()) return text.say.compareLoose(num(best.length));
    return isBest() ? text.say.compareSame(num(best.length)) : text.say.compare(l, num(best.length), share(over()));
  }

  function read(): void {
    const { slots, net, thorns } = soap;
    put(yours, num(net.length));
    put(counts.pins!, `${slots.length}/${MAX_PINS}`);
    put(counts.thorns!, `${thorns.length}/${MAX_THORNS}`);
    bestCell.classList.toggle('on', best !== null);
    put(shortest, best ? num(best.length) : '\u2013');
    const together = joined();
    const top = best !== null && together && over() < SAME;
    put(more, best && together ? (top ? `${one.format(0)}${o.lang === 'en' ? '%' : '\u00a0%'}` : share(over())) : '\u2013');
    put(verdict, best && !together ? text.notJoined : top && net.settled ? text.same : '');
    put(show, worker ? text.counting : best ? text.hide : text.show);
    show.setAttribute('aria-busy', String(worker !== null));
    put(hint, hands.off ? text.letGo : note ? note.text : !slots.length && tool !== 'thorns' ? text.empty : text.hint[tool]);
    hint.classList.toggle('loud', hands.off || note !== null);
  }

  function lonely(): number[] {
    const pieces = soap.pieces();
    if (!soap.net.snapshot.films.length || pieces.length < 2) return [];
    const biggest = pieces.reduce((a, b) => (b.length > a.length ? b : a));
    return pieces.filter((p) => p !== biggest).flat();
  }

  function frame(dt: number): void {
    if (closed) return;
    if (note && (note.left -= dt) <= 0) note = null;
    hush -= dt;
    if (hasty) hurry(dt);
    const events = hands.step(dt);
    if (o.reduced && !hands.busy) events.push(...soap.net.settle());
    if (hands.busy) view.setBoard(soap.board, false);
    effects(events);
    hands.update();
    if (untold && soap.net.settled && !hands.busy && !hasty && !worker && hush <= 0) {
      untold = false;
      say(describe());
    }
    const goal = best ? 1 : 0;
    amount = o.reduced ? goal : Math.max(0, Math.min(1, amount + Math.sign(goal - amount) * (dt / FADE)));
    if (!best && amount === 0) ghost = null;
    read();
    view.render(
      {
        net: soap.net.snapshot,
        drag: hands.drag,
        hover: hands.hover,
        doomed: hands.doomed,
        ghost: ghost ? { net: ghost, amount } : null,
        mark: hands.mark,
        lonely: hands.busy ? [] : lonely(),
      },
      dt,
    );
  }

  // ------------------------------------------------------------ coming and going

  function relayout(): void {
    const [w, tall] = [window.innerWidth, window.innerHeight];
    const [a, b] = [left.getBoundingClientRect(), right.getBoundingClientRect()];
    if (w <= tall) view.setInsets({ top: a.bottom + 2, right: 4, bottom: tall - b.top + 4, left: 4 });
    else view.setInsets({ top: 8, right: w - b.left + 4, bottom: 8, left: a.right + 4 });
  }

  function leave(): void {
    play('tap');
    close();
    o.onClose();
  }

  function close(): void {
    if (closed) return;
    closed = true;
    quit.abort();
    forget(true);
    window.clearTimeout(copyTimer);
    root.remove();
    canvas.removeAttribute('aria-describedby');
    canvas.style.cursor = '';
    if (trayInHash(location.hash) !== undefined) history.replaceState(history.state, '', location.pathname + location.search);
  }

  pick(tool, true);
  if (!fromAddress()) {
    load(preset('square'));
    keepAddress();
  }
  read();
  relayout();
  heading.focus();
  return { frame, relayout, close };
}
