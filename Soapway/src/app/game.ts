// The conductor: holds the run, the board in play and the workshop state, and joins soap, picture, input and panels.
import {
  type Anchor, type Board, type BoardSpec, type Meta, type NetEvent, type RunState, type SoapNetApi, type Vec2, type ViewApi, type ViewFrame,
} from '../contracts';
import { bankRun, purchase } from '../core/meta';
import { SoapNet } from '../core/net';
import { BOARDS_PER_RUN, buy, canPop, chargePop, chooseDoor, finishBoard, leave, newRun, next, popPrice, takeCharm, water } from '../core/run';
import { CHARM, PEARL_PIN_PEARLS } from '../core/tuning';
import { getBoard, prefetch } from './boards';
import { better, dayOf, dayText, plainLink, shareText, startDaily, type DailyBest, type DailyRun, type Mark } from './daily';
import { Demo } from './demo';
import { focusables, h, put, svg } from './dom';
import { cost, lang, num, setLang, t } from './i18n';
import { ui as icons } from './icons';
import { Input } from './input';
import { loadDaily, loadMeta, loadRun, loadSettings, saveDaily, saveMeta, saveRun, saveSettings, type Lesson } from './save';
import { dropped } from './ending';
import { drawBest } from './solve';
import { play as sound, setSound, unlock } from './sound';
import { closeDialogs, dialogOpen, onDialogsClosed } from './ui/dialog';
import { confirmNewRun, helpDialog, pauseDialog, settingsDialog, workshopDialog } from './ui/dialogs';
import { Hud, portrait } from './ui/hud';
import { brokenScreen, charmScreen, doorsScreen, endScreen, lessonTip, price, resultSheet, shopScreen, springScreen, STARS, titleScreen } from './ui/screens';

const EMPTY = { nodes: [], films: [] };
const calmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

export class Game {
  private readonly settings = loadSettings();
  private meta: Meta = loadMeta();
  private run: RunState | null = null;
  private board: Board | null = null;
  private net: SoapNetApi | null = null;
  private readonly input: Input;
  private readonly demo: Demo;
  private hud!: Hud;
  private readonly stage = document.getElementById('stage')!;
  private readonly fx = document.getElementById('fx')!;
  private readonly live = document.getElementById('live')!;
  private screen: HTMLElement | null = null;
  private readonly hand = svg(icons.hand, 'hand');
  private readonly chip = h('span', { class: 'float chip-price' });

  private mode: 'title' | 'run' | 'bath' = 'title';
  private bath: { frame(dt: number): void; relayout(): void; close(): void } | null = null;
  private bathHost: HTMLElement | null = null;
  /** set while the run in play is the run of the day */
  private daily: { day: string; marks: Mark[] } | null = null;
  private dailyDone: DailyBest | null = null;
  /** the board is set and its result is being shown */
  private setting = false;
  private gaveUp = false;
  private opened: number | null = null;
  private seed: number | null = null;
  private ghost = 0;
  private ghostGoal = 0;
  private mark: Vec2 | null = null;
  private compassUsed = false;
  private wasReady = false;
  private temp: { text: string; until: number } | null = null;
  private handClock = 0;
  /** grows whenever the screen changes; late answers compare it */
  private epoch = 0;
  private last = 0;
  private lonely: number[] = [];
  private dry = 0;
  /** the soap has moved since it last lay still */
  private stirred = false;
  /** length of the last joined net at rest, and the shortest so far, on this board */
  private lastRest: number | null = null;
  private bestHere: number | null = null;
  private change: { by: number; until: number } | null = null;
  /** the last charge, given back if the soap settles into the net it was paid for changing */
  private stake: { run: RunState; length: number; films: number; pieces: number; fee: number; at: Vec2 } | null = null;
  private queue: { text: string; lesson: Lesson }[] = [];
  private readonly frame: ViewFrame = { net: EMPTY, drag: null, hover: null, ghost: null, mark: null, lonely: [] };

  constructor(private readonly canvas: HTMLCanvasElement, private readonly view: ViewApi) {
    setLang(this.settings.lang);
    setSound(this.settings.sound);
    this.demo = new Demo(view);
    this.input = new Input(canvas, view, {
      play: () => (this.playing && this.net && this.board ? { net: this.net, board: this.board } : null),
      canPop: () => !!this.run && canPop(this.run),
      grabbed: () => sound('grab'),
      draw: (from, to) => this.draw(from, to),
      pop: (film, at) => this.pop(film, at),
      refuse: (why, at) => this.refuse(why, at),
      set: () => this.set(),
      say: (what) => this.say(what),
    });
    this.fx.append(this.hand, this.chip);
    this.hand.hidden = this.chip.hidden = true;
    this.makeHud();
    this.applyTheme();
    this.applyCalm();
    calmQuery.addEventListener('change', () => this.applyCalm());
    window.addEventListener('resize', () => {
      this.view.resize();
      if (this.mode === 'bath') return this.bath?.relayout();
      this.layout();
    });
    window.addEventListener('storage', (e) => {
      if (e.key !== 'soapway.meta') return;
      this.meta = loadMeta();
      if (this.mode === 'title' && !dialogOpen()) this.show(false);
    });
    window.addEventListener('hashchange', () => this.fromAddress());
    for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, unlock, true);
    // the tray takes focus by itself; its frame is only for people who use the keys
    const keys = (on: boolean) => () => document.documentElement.classList.toggle('keys', on);
    window.addEventListener('keydown', keys(true), true);
    window.addEventListener('pointerdown', keys(false), true);
    window.addEventListener('keydown', (e) => {
      if (this.mode !== 'run' || dialogOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') this.pause();
      else if (e.code === 'KeyS' && this.playing) this.set();
    });
    onDialogsClosed(() => {
      if (this.playing) this.canvas.focus({ preventScroll: true });
    });
    this.fromAddress();
    void document.fonts?.ready.then(() => this.layout());
    requestAnimationFrame((now) => {
      this.last = now;
      this.tick(now);
    });
  }

  // ---------------------------------------------------------------- small things

  private get calm(): boolean {
    return this.settings.calm ?? calmQuery.matches;
  }
  /** the player may touch the soap */
  private get playing(): boolean {
    return this.mode === 'run' && this.run?.phase === 'board' && !!this.board && !this.setting && !dialogOpen();
  }

  private announce(text: string): void {
    // the same words twice must still be read twice
    this.live.textContent = this.live.textContent === text ? `${text}\u00a0` : text;
  }

  private applyCalm(): void {
    document.documentElement.classList.toggle('calm', this.calm);
    this.view.setReducedMotion(this.calm);
  }

  private applyTheme(): void {
    document.documentElement.dataset.theme = this.meta.theme;
    this.view.setTheme(this.meta.theme);
    const ground = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', ground);
  }

  private makeHud(): void {
    const old = this.hud?.root;
    this.hud = new Hud({ menu: () => this.pause(), sound: () => this.toggleSound(!this.settings.sound), set: () => this.set(), compass: () => this.compass() }, this.settings.sound);
    if (old) old.replaceWith(this.hud.root);
    else this.stage.append(this.hud.root);
    this.canvas.setAttribute('aria-label', t().hud.tray);
  }

  private toggleSound(on: boolean): void {
    this.settings.sound = on;
    saveSettings(this.settings);
    setSound(on);
    unlock();
    this.hud.setSound(on);
    sound('tap');
    if (this.mode === 'title' && !dialogOpen()) this.show(false);
  }

  private learned(lesson: Lesson): boolean {
    return this.settings.seen.includes(lesson);
  }
  private learn(lesson: Lesson): void {
    if (this.learned(lesson)) return;
    this.settings.seen.push(lesson);
    saveSettings(this.settings);
  }

  private hint(text: string, seconds: number): void {
    this.temp = { text, until: performance.now() + seconds * 1000 };
  }

  private float(text: string, at: Vec2, cls = ''): void {
    const p = this.view.toScreen(at);
    const el = h('span', { class: `float ${cls}`.trim() }, text);
    el.style.left = `${p.x}px`;
    el.style.top = `${p.y}px`;
    this.fx.append(el);
    window.setTimeout(() => el.remove(), 1200);
  }

  private layout(): void {
    if (this.mode === 'bath') return;
    if (this.mode === 'title') {
      const top = this.screen?.querySelector('.title-top')?.getBoundingClientRect();
      const menu = this.screen?.querySelector('.title-menu')?.getBoundingClientRect();
      if (!top || !menu) return;
      if (portrait()) this.view.setInsets({ top: top.bottom, right: 0, bottom: window.innerHeight - menu.top, left: 0 });
      else this.view.setInsets({ top: 16, right: window.innerHeight <= 560 ? 72 : 16, bottom: 16, left: Math.max(top.right, menu.right) });
      return;
    }
    const insets = this.hud.insets(!!this.board?.spec.lesson && !this.setting);
    const sheet = this.screen?.classList.contains('sheet') ? this.screen.getBoundingClientRect() : null;
    if (sheet) {
      // offsets, not the animated box: the sheet may still be sliding in
      if (portrait()) insets.bottom = this.screen!.offsetHeight + 14;
      else insets.right = (this.screen!.offsetWidth + 28) * (this.screen!.currentCSSZoom ?? 1);
    }
    this.view.setInsets(insets);
  }

  // ---------------------------------------------------------------- moving between screens

  /** #seed=<n> starts that run, unless another one is under way: then the title asks. */
  private fromAddress(): void {
    if (/^#bath(?:=|$)/.test(location.hash)) {
      if (this.mode !== 'bath') void this.openBath();
      return;
    }
    if (this.mode === 'bath') this.dropBath();
    const found = /(?:^#|&)seed=(\d{1,10})(?:&|$)/.exec(location.hash);
    this.seed = found ? Number(found[1]) >>> 0 : null;
    const saved = loadRun();
    if (this.seed !== null && (!saved || saved.seed === this.seed)) {
      if (saved) this.resume();
      else this.start();
    } else {
      this.toTitle();
    }
  }

  private toTitle(): void {
    this.mode = 'title';
    this.run = null;
    this.daily = null;
    this.show();
  }

  private start(): void {
    const seed = this.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000;
    this.settings.depth = Math.min(this.settings.depth, this.meta.depthOpen);
    this.gaveUp = false;
    this.daily = null;
    this.hud.snap();
    this.enter(newRun(this.meta, seed, this.settings.depth));
  }

  private resume(): void {
    const saved = loadRun();
    if (!saved) return this.toTitle();
    this.gaveUp = false;
    this.daily = null;
    this.hud.snap();
    this.enter(saved);
  }

  private askStart(): void {
    const saved = loadRun();
    if (!saved || saved.phase === 'won' || saved.phase === 'lost') return this.start();
    confirmNewRun(saved, () => {
      this.bank(dropped(saved));
      saveRun(null);
      this.start();
    });
  }

  /** today's run: goes on where it was left, or begins */
  private playDaily(): void {
    const day = dayOf(new Date());
    let run: DailyRun | null = loadDaily().run;
    if (run && run.day !== day) {
      // left unfinished on an earlier day: its pearls are kept
      this.bank(dropped(run.state));
      run = null;
    }
    run ??= startDaily(day);
    this.gaveUp = false;
    this.daily = { day: run.day, marks: run.marks };
    this.dailyDone = null;
    this.hud.snap();
    this.enter(run.state);
  }

  private dailyLine(): string {
    const { run, best } = loadDaily();
    const day = dayOf(new Date());
    if (run?.day === day) return t().continueAt(Math.min(run.state.step + 1, BOARDS_PER_RUN), BOARDS_PER_RUN);
    return best?.day === day ? t().daily.best(best.step, BOARDS_PER_RUN) : t().daily.fresh;
  }

  /** null when it is on the clipboard, else the text itself */
  private async copyDaily(): Promise<string | null> {
    const text = shareText(this.dailyDone!, lang(), plainLink(location.href));
    sound('tap');
    try {
      await navigator.clipboard.writeText(text);
      return null;
    } catch {
      return text;
    }
  }

  /** how this run is called on the pause and end screens */
  private runLabel(run: RunState): string {
    return this.daily ? t().daily.label(dayText(this.daily.day, lang())) : t().menu.seed(run.seed);
  }

  /** a new state of the run: remember it, bank it if it is over, show it */
  private enter(run: RunState): void {
    this.mode = 'run';
    this.run = run;
    this.keep(run);
    this.show();
  }

  private keep(run: RunState): void {
    const over = run.phase === 'won' || run.phase === 'lost';
    if (this.daily) {
      const { day, marks } = this.daily;
      const { best } = loadDaily();
      if (!over) return saveDaily({ v: 1, run: { day, state: run, marks }, best });
      this.dailyDone = { day, step: run.step, marks: [...marks] };
      this.bank(run);
      return saveDaily({ v: 1, run: null, best: better(best, this.dailyDone) });
    }
    if (!over) return saveRun(run);
    this.bank(run);
    saveRun(null);
    if (this.seed === run.seed) {
      // the address has been played; Play again means a new run
      this.seed = null;
      history.replaceState(null, '', location.pathname + location.search);
    }
  }

  private bank(run: RunState): void {
    // read again: another tab may have been to the workshop
    const before = loadMeta();
    this.meta = bankRun(before, run);
    this.opened = this.meta.depthOpen > before.depthOpen ? this.meta.depthOpen : null;
    saveMeta(this.meta);
  }

  // ---------------------------------------------------------------- the bath

  /** The free tray has its own interface, pointers and frame; this class only lends it the picture and the sounds. */
  private async openBath(): Promise<void> {
    const epoch = ++this.epoch;
    const module = await import('./bath/index').catch((error: unknown) => {
      console.error(error);
      return null;
    });
    if (epoch !== this.epoch) return;
    if (!module) return this.leaveBath();
    closeDialogs();
    this.demo.stop();
    this.clearBoard();
    this.hud.show('off');
    this.place(null, false);
    this.hand.hidden = this.chip.hidden = true;
    this.canvas.style.cursor = '';
    this.run = null;
    this.daily = null;
    this.mode = 'bath';
    this.reach(true);
    this.view.setWater(0);
    document.documentElement.dataset.screen = 'bath';
    this.bathHost = h('div', { class: 'bath-host' });
    this.stage.append(this.bathHost);
    this.bath = module.openBath({
      view: this.view,
      host: this.bathHost,
      canvas: this.canvas,
      lang: lang(),
      reduced: this.calm,
      play: (name) => sound(name),
      onClose: () => this.leaveBath(),
    });
  }

  private dropBath(): void {
    const { bath } = this;
    this.bath = null;
    bath?.close();
    this.mode = 'title';
    this.bathHost?.remove();
    this.bathHost = null;
    this.canvas.setAttribute('aria-label', t().hud.tray);
    this.canvas.style.cursor = '';
  }

  private leaveBath(): void {
    // close() may answer with onClose once more
    if (this.mode === 'bath' && !this.bath) return;
    if (this.mode === 'bath') this.dropBath();
    if (/^#bath/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
    this.toTitle();
  }

  private place(screen: HTMLElement | null, focus: boolean): void {
    // a panel redrawn in place keeps the keyboard where it was
    const at = this.screen ? focusables(this.screen).indexOf(document.activeElement as HTMLElement) : -1;
    this.screen?.remove();
    this.screen = screen;
    if (screen) this.stage.append(screen);
    if (!focus) {
      if (screen && at >= 0) (focusables(screen)[at] ?? focusables(screen)[0])?.focus({ preventScroll: true });
      return;
    }
    if (!screen) this.canvas.focus({ preventScroll: true });
    else screen.querySelector<HTMLElement>('h2[tabindex]')?.focus({ preventScroll: true });
  }

  /** the tray is a control only while there is something to do on it */
  private reach(on: boolean): void {
    this.canvas.tabIndex = on ? 0 : -1;
    if (on) this.canvas.removeAttribute('aria-hidden');
    else this.canvas.setAttribute('aria-hidden', 'true');
  }

  private clearBoard(): void {
    this.stirred = false;
    this.lastRest = this.bestHere = null;
    this.change = null;
    this.stake = null;
    this.queue = [];
    this.board = null;
    this.net = null;
    this.mark = null;
    this.ghost = this.ghostGoal = 0;
    this.temp = null;
    this.setting = false;
    this.input.reset();
    this.hud.setTip(null);
  }

  /** builds the panel for the present state; `fresh` false redraws it in place (language, sound, a purchase) */
  private show(fresh = true): void {
    if (this.mode === 'bath') return;
    if (fresh) this.epoch++;
    const { run } = this;
    this.reach(this.mode === 'run' && run?.phase === 'board');
    // step already counts the board whose result is on show
    this.view.setWater(this.mode === 'title' || !run ? 0 : water(run.phase === 'result' ? run.step - 1 : run.step));
    document.documentElement.dataset.screen = this.mode === 'title' ? 'title' : run!.phase;
    if (this.mode === 'title') {
      if (fresh) this.clearBoard();
      this.hud.show('off');
      const saved = loadRun();
      this.settings.depth = Math.min(this.settings.depth, this.meta.depthOpen);
      const screen = titleScreen({
        meta: this.meta,
        saved,
        steps: BOARDS_PER_RUN,
        seed: this.seed,
        depth: this.settings.depth,
        sound: this.settings.sound,
        daily: this.dailyLine(),
        playDaily: () => this.playDaily(),
        bath: () => {
          sound('tap');
          void this.openBath();
        },
        play: () => this.askStart(),
        resume: () => this.resume(),
        workshop: () => this.workshop(),
        help: () => this.help(),
        settings: () => this.openSettings(),
        toggleSound: () => this.toggleSound(!this.settings.sound),
        setDepth: (d) => {
          this.settings.depth = d;
          saveSettings(this.settings);
          sound('tap');
          this.show(false);
        },
      });
      if (!fresh) screen.classList.add('still');
      this.place(screen, false);
      this.layout();
      if (fresh || !this.demo.net) this.demo.start();
      return;
    }
    if (!run) return;
    this.demo.stop();
    if (run.phase === 'board') {
      this.hud.show('board');
      if (fresh) void this.openBoard(run);
      else {
        this.place(null, false);
        this.layout();
      }
      return;
    }
    this.hud.show('top');
    if (run.phase === 'result' && run.result) {
      if (fresh && !this.setting) void this.reopenResult(run);
      this.place(resultSheet(run.result, run.door?.kind, false, () => this.go(next(run))), fresh);
      this.layout();
      prefetch(this.ahead(next(run)));
      return;
    }
    if (fresh) {
      this.clearBoard();
      this.view.setBoard(null);
    }
    this.place(this.panel(run), fresh);
    if (!fresh) this.screen?.classList.add('still');
    prefetch(this.ahead(run));
  }

  /** specs that may be played next */
  private ahead(run: RunState): (BoardSpec | null)[] {
    if (run.phase === 'board') return [run.door?.spec ?? null];
    if (run.phase === 'charm') return this.ahead(takeCharm(run, null));
    if (run.phase === 'shop' || run.phase === 'spring') return this.ahead(leave(run));
    return run.phase === 'doors' ? run.doors.map((d) => d.spec) : [];
  }

  private panel(run: RunState): HTMLElement {
    switch (run.phase) {
      case 'charm':
        return charmScreen(run, (i) => {
          sound(i === null ? 'tap' : 'charm');
          this.enter(takeCharm(run, i));
        });
      case 'shop':
        return shopScreen(run, {
          buy: (i) => {
            const after = buy(run, i);
            if (after === run) return sound('refuse');
            sound('buy');
            const what = run.shop[i]!.charm;
            this.announce(t().shop.bought(what === 'soap' ? t().shop.soap.name : t().charm[what].name));
            this.run = after;
            this.keep(after);
            this.show(false);
            this.screen?.querySelector<HTMLElement>('button:not([disabled])')?.focus({ preventScroll: true });
          },
          leave: () => this.go(leave(run)),
        });
      case 'spring':
        sound('fill');
        return springScreen(run, () => this.go(leave(run)));
      case 'won':
      case 'lost':
        return endScreen(run, {
          gaveUp: this.gaveUp,
          opened: this.opened,
          steps: BOARDS_PER_RUN,
          label: this.runLabel(run),
          daily: this.daily && this.dailyDone ? { best: this.dailyDone, copy: () => this.copyDaily() } : null,
          again: () => (this.daily ? this.playDaily() : this.start()),
          workshop: () => this.workshop(),
          title: () => this.toTitle(),
        });
      default:
        return doorsScreen(run.doors, (i) => {
          sound('door');
          this.enter(chooseDoor(run, i));
        });
    }
  }

  private go(run: RunState): void {
    sound(run.phase === 'won' ? 'win' : 'tap');
    this.enter(run);
  }

  // ---------------------------------------------------------------- one board

  private async openBoard(run: RunState): Promise<void> {
    const epoch = this.epoch;
    this.clearBoard();
    this.place(null, true);
    const spec = run.door?.spec;
    if (!spec) return this.broken();
    const slow = window.setTimeout(() => {
      if (epoch === this.epoch) this.hint(t().loading, 60);
    }, 300);
    let board: Board;
    try {
      board = await getBoard(spec, true);
    } catch (error) {
      console.error(error);
      if (epoch === this.epoch) this.broken();
      return;
    } finally {
      window.clearTimeout(slow);
    }
    if (epoch !== this.epoch) return;
    this.temp = null;
    this.board = board;
    this.net = new SoapNet(board.pins, board.thorns);
    this.compassUsed = false;
    this.wasReady = false;
    this.handClock = 0;
    this.hud.setTip(lessonTip(board));
    this.layout();
    this.view.setBoard(board);
    if (board.thorns.length && !this.learned('thorn')) this.queue.push({ text: t().tips.thorn, lesson: 'thorn' });
    if (board.pins.some((p) => p.kind === 'pearl') && !this.learned('pearl')) this.queue.push({ text: t().tips.pearl(PEARL_PIN_PEARLS + (run.charms.includes('diver') ? CHARM.diverPearls : 0)), lesson: 'pearl' });
    this.announce(t().hud.step(run.step + 1, BOARDS_PER_RUN));
  }

  /** after a reload in the middle of a result: the board and the gold net, without the player's soap */
  private async reopenResult(run: RunState): Promise<void> {
    const epoch = this.epoch;
    this.clearBoard();
    if (!run.door?.spec) return;
    const board = await getBoard(run.door.spec, true).catch(() => null);
    if (!board || epoch !== this.epoch) return;
    this.board = board;
    this.view.setBoard(board);
    this.ghostGoal = 1;
  }

  private broken(): void {
    this.hud.show('off');
    this.place(brokenScreen(t().crash.title, t().crash.text, h('button', { class: 'btn', type: 'button', onclick: () => location.reload() }, t().crash.reload)), false);
  }

  private draw(from: Anchor, to: Anchor): void {
    const { net, run } = this;
    if (!net || !run) return;
    const end = net.aim(from, to);
    const fee = popPrice(run);
    const before = this.wager(net, run, fee, end);
    const made = net.draw(from, to);
    if (!made.ok) {
      if (made.reason === 'thorn') this.refuse('thorn', end);
      return;
    }
    this.view.burst('join', end);
    // only a ring the player closed is paid for; films that drift together burst free
    if (made.ring) {
      this.charge(run, before);
      sound('swap');
      if (fee > 0) this.float(price(fee), end);
      if (!this.learned('ring')) {
        this.hint(t().tips.ringDone, 6);
        this.learn('ring');
      }
    } else {
      sound('join', net.snapshot.films.length);
    }
    this.announce(t().keys.joined);
    this.after(net);
  }

  private pop(film: number, at: Vec2): void {
    const { net, run } = this;
    if (!net || !run || !canPop(run)) return;
    const fee = popPrice(run);
    const before = this.wager(net, run, fee, at);
    if (!net.pop(film)) return;
    this.charge(run, before);
    if (fee > 0) this.float(price(fee), at);
    this.announce(t().keys.burst);
    this.after(net);
  }

  /** what to give back if this charge turns out to change nothing; null when the soap was still moving */
  private wager(net: SoapNetApi, run: RunState, fee: number, at: Vec2): Game['stake'] {
    return net.settled ? { run, length: net.length, films: net.snapshot.films.length, pieces: net.pieces, fee, at } : null;
  }

  private charge(run: RunState, before: Game['stake']): void {
    this.run = chargePop(run);
    this.stake = before;
    // saved at once, so a reload does not give the soap back
    this.keep(this.run);
  }

  /** the soap has come to rest after a change */
  private rested(net: SoapNetApi): void {
    const { stake, lastRest } = this;
    if (net.connected) {
      if (lastRest !== null && Math.abs(net.length - lastRest) >= 0.005) this.change = { by: net.length - lastRest, until: performance.now() + 2600 };
      this.lastRest = net.length;
      this.bestHere = Math.min(this.bestHere ?? Infinity, net.length);
    }
    if (!stake || Math.abs(net.length - stake.length) > 0.002 || net.pieces !== stake.pieces || net.snapshot.films.length !== stake.films) return;
    this.stake = null;
    this.run = stake.run;
    this.keep(stake.run);
    const text = stake.fee > 0 ? `+${cost(stake.fee)}, ${t().tips.sameNet}` : t().tips.sameNet;
    this.float(text, stake.at, 'back');
    this.announce(text);
  }

  private after(net: SoapNetApi): void {
    this.stirred = true;
    if (this.calm) this.effects(net.settle());
  }

  private refuse(why: 'pop' | 'ring' | 'thorn', at: Vec2): void {
    sound('refuse');
    if (why !== 'thorn') this.hud.shakeTank();
    this.float('×', at, 'no');
    this.hint(t().refuse[why], 2.6);
    this.announce(t().refuse[why]);
  }

  private say(what: Anchor | 'started' | 'cancelled'): void {
    const d = t().keys;
    if (what === 'started') this.announce(d.started);
    else if (what === 'cancelled') this.announce(d.cancelled);
    else if (what.type === 'film') this.announce(d.film);
    else {
      const pins = this.board!.pins;
      const pin = pins[what.pin]!;
      const required = pins.filter((p) => p.kind === 'pin');
      this.announce(pin.kind === 'pearl' ? d.pearl : d.pin(required.indexOf(pin) + 1, required.length));
    }
  }

  private effects(events: readonly NetEvent[]): void {
    for (const e of events) {
      if (e.type === 'pop') {
        this.view.burst(e.cause === 'thorn' ? 'thorn' : 'pop', e.a, e.b);
        if (this.mode === 'run') sound(e.cause === 'thorn' ? 'thorn' : 'pop');
        if (this.mode === 'run' && e.cause === 'thorn') {
          this.hint(t().tips.thornBurst, 4);
          this.announce(t().tips.thornBurst);
        }
      } else {
        this.view.burst(e.type, e.at);
        if (this.mode === 'run') sound(e.type);
      }
    }
  }

  private compass(): void {
    const { board } = this;
    if (!board || this.compassUsed || !this.playing) return;
    this.compassUsed = true;
    const junctions = board.best.nodes.slice(board.best.nodes.length - board.best.junctions);
    if (board.best.junctions === 0 || junctions.length === 0) return this.hint(t().compass.none, 5);
    this.mark = junctions.reduce((a, b) => (Math.hypot(b.x, b.y) < Math.hypot(a.x, a.y) ? b : a));
    sound('charm');
  }

  /** pins outside the biggest piece, and how many have no film at all */
  private census(net: SoapNetApi, board: Board): void {
    const { nodes, films } = net.snapshot;
    const root = new Map<number, number>();
    for (const n of nodes) root.set(n.id, n.id);
    const find = (x: number): number => {
      let r = x;
      while (root.get(r) !== r) r = root.get(r)!;
      root.set(x, r);
      return r;
    };
    const wet = new Set<number>();
    for (const f of films) {
      root.set(find(f.a), find(f.b));
      wet.add(f.a).add(f.b);
    }
    const size = new Map<number, number>();
    const pins = nodes.filter((n) => n.pin >= 0 && board.pins[n.pin]!.kind === 'pin');
    for (const n of pins) size.set(find(n.id), (size.get(find(n.id)) ?? 0) + 1);
    let big = -1;
    for (const [r, n] of size) if (n > 1 && n > (size.get(big) ?? 0)) big = r;
    this.lonely = pins.filter((n) => find(n.id) !== big).map((n) => n.pin);
    this.dry = pins.filter((n) => !wet.has(n.id)).length;
  }

  private readiness(net: SoapNetApi | null): { ready: boolean; text: string } {
    const d = t().set;
    if (!net) return { ready: false, text: '…' };
    if (this.dry > 0) return { ready: false, text: d.dry(this.dry) };
    if (!net.connected) return { ready: false, text: d.pieces(net.pieces) };
    if (!net.settled) return { ready: false, text: d.moving };
    return { ready: true, text: d.ready };
  }

  private set(): void {
    const { net, board, run } = this;
    if (!this.playing || !net || !board || !run) return;
    this.census(net, board);
    const state = this.readiness(net);
    if (!state.ready) {
      this.hud.shakeSet();
      sound('refuse');
      this.announce(state.text);
      return;
    }
    const epoch = this.epoch;
    this.setting = true;
    this.input.reset();
    this.temp = null;
    this.hud.setTip(null);
    this.hud.closePopover();
    this.canvas.style.cursor = '';
    const after = finishBoard(run, { length: net.length, best: board.best.length, pearlsJoined: net.pearlsJoined });
    if (this.daily) this.daily.marks = [...this.daily.marks, after.phase === 'lost' ? 'lost' : after.result!.grade];
    // saved at once, so a reload cannot take a bad net back
    this.keep(after);
    this.ghostGoal = 1;
    sound('set');
    const perfect = after.result?.grade === 'perfect';
    window.setTimeout(() => {
      if (epoch !== this.epoch) return;
      const r = after.result!;
      if (perfect) {
        this.view.burst('perfect', { x: 0, y: 0 });
        sound('perfect');
      } else if (r.paid > 0.005) sound('drain');
      this.run = after;
      this.hud.show('top');
      const lost = after.phase === 'lost';
      const go = (): void => {
        if (!lost) return this.go(next(after));
        sound('lose');
        this.show();
      };
      document.documentElement.dataset.screen = 'result';
      this.place(resultSheet(r, after.door?.kind, lost, go), true);
      this.layout();
      for (let i = 0; i < STARS[r.grade] && !lost; i++) window.setTimeout(() => epoch === this.epoch && sound('star', i), 350 + i * 200);
      if (r.pearls > 0) this.countUp(this.screen!, 700);
      if (!lost) prefetch(this.ahead(next(after)));
      this.announce(lost ? `${t().end.lost}. ${t().result.dry}` : t().result.announce(t().grade[r.grade], num(r.waste), t().pearlCount(r.pearls)));
    }, this.calm ? 250 : 950);
  }

  /** pearls run up one by one, with a sound each */
  private countUp(root: HTMLElement, delay: number): void {
    const el = root.querySelector<HTMLElement>('[data-count]');
    if (!el || this.calm) return;
    const total = Number(el.dataset.count);
    el.textContent = '+0';
    const each = Math.min(130, 900 / total);
    for (let i = 1; i <= total; i++) {
      window.setTimeout(() => {
        if (!el.isConnected) return;
        el.textContent = `+${i}`;
        sound('pearl', i % 8);
      }, delay + i * each);
    }
  }

  // ---------------------------------------------------------------- dialogs

  private pause(): void {
    const { run } = this;
    if (!run || this.mode !== 'run' || dialogOpen()) return;
    this.input.cancel();
    if (run.phase === 'won' || run.phase === 'lost') return this.toTitle();
    // the board has been set but its card is not up yet
    if (this.setting && run.phase === 'board') return;
    sound('tap');
    pauseDialog(run, {
      label: this.runLabel(run),
      help: () => this.help(),
      settings: () => this.openSettings(),
      title: () => this.toTitle(),
      giveUp: () => {
        const end = dropped(run);
        this.gaveUp = end.phase === 'lost';
        sound(this.gaveUp ? 'lose' : 'win');
        this.enter(end);
      },
    });
  }

  private help(): void {
    sound('tap');
    helpDialog();
  }

  private openSettings(): void {
    sound('tap');
    settingsDialog(this.settings, this.calm, {
      sound: (on) => this.toggleSound(on),
      calm: (on) => {
        this.settings.calm = on;
        saveSettings(this.settings);
        this.applyCalm();
      },
      lang: (chosen) => {
        this.settings.lang = chosen;
        saveSettings(this.settings);
        setLang(chosen);
        closeDialogs();
        this.relabel();
      },
    });
  }

  /** everything on screen again, in another language */
  private relabel(): void {
    this.makeHud();
    if (this.mode === 'run' && this.run?.phase === 'lost' && this.setting) this.show();
    else this.show(false);
    if (this.playing && this.board) this.hud.setTip(lessonTip(this.board));
    this.layout();
    this.openSettings();
  }

  private workshop(): void {
    this.meta = loadMeta();
    sound('tap');
    workshopDialog({
      meta: () => this.meta,
      buy: (item) => {
        this.meta = loadMeta();
        const after = purchase(this.meta, item);
        if (after === this.meta) {
          sound('refuse');
          return false;
        }
        this.meta = after;
        saveMeta(after);
        this.applyTheme();
        sound('buy');
        return true;
      },
      theme: (id) => {
        this.meta = { ...loadMeta(), theme: id };
        saveMeta(this.meta);
        this.applyTheme();
        sound('tap');
      },
      onClose: () => {
        if (this.mode !== 'title') return;
        this.show(false);
        this.screen?.querySelector<HTMLElement>('.workshop-door')?.focus({ preventScroll: true });
      },
    });
  }

  // ---------------------------------------------------------------- every frame

  private tick(now: number): void {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (this.bath) this.bath.frame(dt);
    else {
      if (this.mode === 'run') this.runFrame(now, dt);
      else this.titleFrame(dt);
      this.view.render(this.frame, dt);
    }
    requestAnimationFrame((n) => this.tick(n));
  }

  private titleFrame(dt: number): void {
    const { demo, frame } = this;
    this.effects(demo.step(dt));
    frame.net = demo.net?.snapshot ?? EMPTY;
    frame.drag = demo.drag;
    frame.hover = null;
    frame.doomed = [];
    frame.ghost = demo.board && demo.ghost > 0 ? { net: demo.board.best, amount: demo.ghost } : null;
    frame.mark = null;
    frame.lonely = [];
    this.hand.hidden = this.chip.hidden = true;
  }

  private runFrame(now: number, dt: number): void {
    const { net, board, run, frame, input } = this;
    if (!run) return;
    if (net) this.effects(net.step(dt));
    if (net && board) this.census(net, board);
    if (net && !net.settled) this.stirred = true;
    else if (net && this.stirred && this.playing) {
      this.stirred = false;
      this.rested(net);
    }
    if (this.change && now > this.change.until) this.change = null;
    input.update();
    this.ghost += Math.sign(this.ghostGoal - this.ghost) * Math.min(Math.abs(this.ghostGoal - this.ghost), dt / (this.calm ? 0.15 : 0.8));
    frame.net = net?.snapshot ?? EMPTY;
    frame.drag = this.playing ? input.drag : null;
    frame.hover = this.playing ? input.hover : null;
    frame.doomed = this.playing ? input.doomed : [];
    frame.ghost = board && this.ghost > 0 ? { net: board.best, amount: this.ghost } : null;
    frame.mark = this.mark;
    frame.lonely = this.playing ? this.lonely : [];

    const state = this.readiness(net);
    if (this.playing && state.ready && !this.wasReady) sound('ready');
    this.wasReady = state.ready;
    const has = (id: 'level' | 'goggles'): boolean => run.charms.includes(id);
    this.hud.update(
      {
        tank: run.tank,
        tankMax: run.tankMax,
        price: popPrice(run),
        canPop: run.phase !== 'board' || canPop(run),
        pearls: run.pearls,
        step: run.step,
        steps: BOARDS_PER_RUN,
        charms: run.charms,
        length: net?.length ?? 0,
        best: this.bestHere,
        change: this.change?.by ?? null,
        lamp: has('level') && board ? !!net && net.connected && net.length <= board.best.length * (1 + CHARM.levelWithin) : null,
        junctions: has('goggles') && board ? board.best.junctions : null,
        compassUsed: this.compassUsed,
        windUsed: run.windUsed,
        set: state,
      },
      dt,
      this.calm,
    );
    this.tips(now, run, state.ready);
    this.pointers(dt);
  }

  private tips(now: number, run: RunState, ready: boolean): void {
    if (this.playing && this.input.drag?.state === 'ring' && !this.learned('ring')) {
      const fee = popPrice(run);
      this.hint(fee > 0 ? t().tips.ring(num(fee)) : t().tips.ringFree, 0.4);
    }
    if (this.temp && now > this.temp.until) this.temp = null;
    if (!this.temp && this.playing && !this.input.drag) {
      const tip = this.queue.shift();
      if (tip) {
        this.hint(tip.text, 8);
        this.learn(tip.lesson);
      }
    }
    const lesson = this.playing && this.board ? lessonTip(this.board) : null;
    const first = lesson && ready && this.board?.spec.lesson !== 'oblong';
    if (!this.setting) this.hud.setTip(this.temp?.text ?? (first ? t().lessons.done : lesson));
  }

  /** the teaching hand and the price that rides along with a ring */
  private pointers(dt: number): void {
    const { drag } = this.input;
    // the price of a ring rides with the drag, that of a click with the mouse
    const p = !this.playing ? null : drag?.state === 'ring' ? this.view.toScreen(drag.to) : drag ? null : this.input.tapAt;
    this.chip.hidden = !p;
    if (p && this.run) {
      const fee = popPrice(this.run);
      put(this.chip, fee > 0 ? price(fee) : t().hud.free);
      this.chip.classList.toggle('poor', !canPop(this.run));
      this.chip.style.left = `${p.x}px`;
      this.chip.style.top = `${p.y - (drag ? 60 : 30)}px`;
    }

    const pins = this.board?.pins;
    const teach = this.playing && this.board?.spec.lesson === 'three' && !drag && this.lonely.length > 0;
    this.hand.hidden = !teach;
    if (!teach || !pins) {
      this.handClock = 0;
      return;
    }
    this.handClock += dt;
    const to = pins[this.lonely[this.lonely.length === pins.length ? 1 : 0]!]!;
    const from = pins.find((p) => p.id !== to.id && (this.lonely.length === pins.length || !this.lonely.includes(p.id)))!;
    const round = this.calm ? 1.4 : this.handClock % 2.6;
    const k = Math.max(0, Math.min(1, (round - 0.5) / 1.3));
    const s = k * k * (3 - 2 * k);
    const a = this.view.toScreen(from);
    const b = this.view.toScreen(to);
    this.hand.style.transform = `translate(${a.x + (b.x - a.x) * s}px, ${a.y + (b.y - a.y) * s}px) scale(${round < 0.35 || round > 2.1 ? 1.15 : 1})`;
    this.hand.style.opacity = String(Math.min(1, round * 4, (2.6 - round) * 3));
  }

  // ---------------------------------------------------------------- for tests

  readonly probe = {
    state: (): RunState | null => this.run,
    meta: (): Meta => this.meta,
    net: (): SoapNetApi | null => (this.mode === 'run' ? this.net : null),
    board: (): Board | null => (this.mode === 'run' ? this.board : null),
    toScreen: (p: Vec2): Vec2 => this.view.toScreen(p),
    /** draws the best net on the board in play; false if there is none, or it could not be reached */
    solveNow: (): boolean => (this.playing && this.net && this.board ? drawBest(this.net, this.board) : false),
  };
}

declare global {
  interface Window {
    __soapway?: Game['probe'];
  }
}
