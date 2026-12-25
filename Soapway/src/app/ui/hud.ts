// What is around the tray while a run is on: tank, pearls, steps, charms, length and the Set button.
import { type CharmId, type Insets } from '../../contracts';
import { h, kick, put, svg } from '../dom';
import { cost, num, short, t } from '../i18n';
import { charmIcon, pearlIcon, ui } from '../icons';

export interface HudModel {
  tank: number;
  tankMax: number;
  price: number;
  canPop: boolean;
  pearls: number;
  step: number;
  steps: number;
  charms: readonly CharmId[];
  length: number;
  /** shortest joined net at rest on this board so far */
  best: number | null;
  /** what the last change did to the length, for a moment */
  change: number | null;
  /** null: the charm is not held */
  lamp: boolean | null;
  junctions: number | null;
  compassUsed: boolean;
  windUsed: boolean;
  set: { ready: boolean; text: string };
}

export interface HudActions {
  menu(): void;
  sound(): void;
  set(): void;
  compass(): void;
}

export const portrait = (): boolean => window.innerWidth <= window.innerHeight;

export class Hud {
  readonly root: HTMLElement;
  readonly tip = h('p', { class: 'tip', hidden: true });
  private readonly a: HTMLElement;
  private readonly b: HTMLElement;
  private readonly tank = h('div', { class: 'tank', role: 'img' });
  private readonly tankNum = h('b', { class: 'num' });
  private readonly tankMax = h('small');
  private readonly price = h('b', { class: 'price-value' });
  private readonly priceLabel = h('span');
  private readonly priceRow: HTMLElement;
  private readonly pearls = h('b', { class: 'num' });
  private readonly pearlRow: HTMLElement;
  private readonly steps = h('ol', { class: 'steps', role: 'img' });
  private readonly charms = h('div', { class: 'charms', role: 'group' });
  private readonly length = h('b', { class: 'num' });
  private readonly best = h('b');
  private readonly change = h('span', { class: 'change', hidden: true });
  private readonly lamp = h('span', { class: 'chip lamp', hidden: true });
  private readonly junctions = h('span', { class: 'chip', hidden: true });
  private readonly setText = h('small');
  private readonly setButton: HTMLButtonElement;
  private readonly soundButton: HTMLButtonElement;
  private popover: HTMLElement | null = null;
  private popoverFor: HTMLElement | null = null;
  private shownTank = -1;
  private shownPearls = -1;
  private charmKey = '-';
  private stepKey = '';
  private wasReady: boolean | null = null;

  constructor(private readonly act: HudActions, sound: boolean) {
    const d = t();
    this.soundButton = h('button', { class: 'round sound', type: 'button', onclick: () => act.sound() });
    this.setSound(sound);
    this.tank.append(h('div', { class: 'bottle' }, h('div', { class: 'liquid' })));
    this.priceRow = h('div', { class: 'price' }, this.priceLabel, this.price);
    this.pearlRow = h('div', { class: 'pearls', role: 'img' }, svg(pearlIcon), this.pearls);
    this.setButton = h('button', { class: 'btn set', type: 'button', onclick: () => act.set() }, h('span', {}, d.set.label), this.setText);
    this.charms.setAttribute('aria-label', d.hud.charms);
    this.a = h(
      'section',
      { class: 'side side-a' },
      h('button', { class: 'round menu', type: 'button', 'aria-label': d.menu.open, onclick: () => act.menu() }, svg(ui.menu)),
      this.soundButton,
      h('div', { class: 'tank-box' }, this.tank, h('div', { class: 'tank-text' }, h('span', { class: 'label' }, d.hud.tank), h('span', { class: 'tank-num' }, this.tankNum, this.tankMax), this.priceRow)),
      this.pearlRow,
      this.steps,
    );
    this.b = h(
      'section',
      { class: 'side side-b' },
      this.charms,
      h('div', { class: 'reading' }, h('div', { class: 'length' }, h('span', { class: 'label' }, d.hud.length), this.length, h('span', { class: 'best' }, `${d.hud.bestHere} `, this.best)), this.change, this.lamp, this.junctions),
      this.setButton,
    );
    this.root = h('div', { class: 'hud', hidden: true }, this.a, this.tip, this.b);
  }

  /** 'board': all of it; 'top': only the tank side; 'off': nothing */
  show(mode: 'board' | 'top' | 'off'): void {
    this.root.hidden = mode === 'off';
    this.b.hidden = mode !== 'board';
    if (mode !== 'board') this.closePopover();
  }

  setSound(on: boolean): void {
    this.soundButton.replaceChildren(svg(on ? ui.soundOn : ui.soundOff));
    this.soundButton.setAttribute('aria-label', on ? t().sound.on : t().sound.off);
  }

  setTip(text: string | null): void {
    if (text) put(this.tip, text);
    this.tip.hidden = !text;
  }

  update(m: HudModel, dt: number, calm: boolean): void {
    if (this.root.hidden) return;
    const d = t();
    if (this.shownTank < 0 || calm) this.shownTank = m.tank;
    const gap = m.tank - this.shownTank;
    if (Math.abs(gap) > 0.004) {
      if (!this.tank.classList.contains('wobble')) kick(this.tank, 'wobble');
      const pace = Math.max(0.9, Math.abs(gap) * 3) * dt;
      this.shownTank += Math.sign(gap) * Math.min(Math.abs(gap), pace);
    } else {
      this.shownTank = m.tank;
      this.tank.classList.remove('wobble');
    }
    put(this.tankNum, num(this.shownTank));
    put(this.tankMax, ` / ${short(m.tankMax)}`);
    this.tank.style.setProperty('--level', `${(Math.max(0, Math.min(1, this.shownTank / m.tankMax)) * 100).toFixed(1)}%`);
    this.tank.classList.toggle('low', m.tank < 1.5);
    const label = d.hud.tankFull(num(m.tank), short(m.tankMax));
    if (this.tank.getAttribute('aria-label') !== label) this.tank.setAttribute('aria-label', label);
    const poor = !m.canPop && m.price > 0;
    put(this.priceLabel, m.price === 0 ? d.hud.pop : d.hud.nextPop);
    put(this.price, m.price === 0 ? d.hud.free : cost(m.price));
    this.priceRow.classList.toggle('poor', poor);

    if (this.shownPearls !== m.pearls) {
      if (this.shownPearls >= 0) kick(this.pearlRow, 'bump');
      this.shownPearls = m.pearls;
      put(this.pearls, String(m.pearls));
      this.pearlRow.setAttribute('aria-label', `${d.hud.pearls}: ${m.pearls}`);
    }
    this.drawSteps(m.step, m.steps);
    this.drawCharms(m);
    put(this.length, num(m.length));
    put(this.best, m.best === null ? '–' : num(m.best));
    this.change.hidden = m.change === null;
    if (m.change !== null) {
      put(this.change, `${m.change < 0 ? '−' : '+'}${num(Math.abs(m.change))}`);
      this.change.classList.toggle('shorter', m.change < 0);
    }

    this.lamp.hidden = m.lamp === null;
    if (m.lamp !== null) {
      this.lamp.classList.toggle('lit', m.lamp);
      put(this.lamp, m.lamp ? d.hud.lampOn : d.hud.lampOff);
    }
    this.junctions.hidden = m.junctions === null;
    if (m.junctions !== null) put(this.junctions, d.hud.junctions(m.junctions));

    put(this.setText, m.set.text);
    if (m.set.ready !== this.wasReady) {
      this.wasReady = m.set.ready;
      this.setButton.classList.toggle('ready', m.set.ready);
      this.setButton.setAttribute('aria-disabled', String(!m.set.ready));
    }
  }

  /** the figures jump to the truth instead of running there, for a new run */
  snap(): void {
    this.shownTank = -1;
    this.shownPearls = -1;
  }

  shakeSet(): void {
    kick(this.setButton, 'shake');
  }
  shakeTank(): void {
    kick(this.tank.parentElement!, 'shake');
  }

  /** CSS pixels covered at each side */
  insets(withTip: boolean): Insets {
    const w = window.innerWidth;
    const tall = window.innerHeight;
    const a = this.a.getBoundingClientRect();
    const b = this.b.hidden ? null : this.b.getBoundingClientRect();
    const tip = withTip && !this.tip.hidden ? this.tip.getBoundingClientRect() : null;
    if (portrait()) return { top: Math.max(a.bottom, tip?.bottom ?? 0) + 2, right: 4, bottom: b ? tall - b.top + 2 : 8, left: 4 };
    return { top: tip ? tip.bottom : 8, right: b ? w - b.left : 8, bottom: 8, left: a.right };
  }

  private drawSteps(step: number, steps: number): void {
    const key = `${step}/${steps}`;
    if (key === this.stepKey) return;
    this.stepKey = key;
    this.steps.setAttribute('aria-label', t().hud.step(Math.min(step + 1, steps), steps));
    this.steps.replaceChildren(
      ...Array.from({ length: steps }, (_, i) => {
        const boss = i % 4 === 3;
        return h('li', { class: `dot${boss ? ' boss' : ''}${i < step ? ' done' : i === step ? ' now' : ''}` }, boss && svg(ui.crown));
      }),
    );
  }

  private drawCharms(m: HudModel): void {
    const key = `${m.charms.join()}|${m.compassUsed}|${m.windUsed}`;
    if (key === this.charmKey) return;
    this.charmKey = key;
    this.closePopover();
    this.charms.hidden = m.charms.length === 0;
    this.charms.replaceChildren(
      ...m.charms.map((id) => {
        const used = (id === 'compass' && m.compassUsed) || (id === 'wind' && m.windUsed);
        const button = h('button', { class: `charm${used ? ' used' : ''}${id === 'compass' && !used ? ' call' : ''}`, type: 'button', 'aria-label': t().charm[id].name, 'aria-expanded': 'false' }, svg(charmIcon[id]));
        button.addEventListener('click', () => this.togglePopover(button, id, used));
        return button;
      }),
    );
  }

  private togglePopover(button: HTMLElement, id: CharmId, used: boolean): void {
    const same = this.popoverFor === button;
    this.closePopover();
    if (same) return;
    const c = t().charm[id];
    const pop = h('div', { class: 'popover', role: 'status' }, h('b', {}, c.name), h('p', {}, c.text));
    if (id === 'compass' && !used) {
      const use = (): void => {
        this.closePopover();
        this.act.compass();
      };
      pop.append(h('button', { class: 'btn small', type: 'button', onclick: use }, t().compass.use));
    }
    // next to its button in reading order, so Tab finds it
    button.after(pop);
    const r = button.getBoundingClientRect();
    const box = pop.getBoundingClientRect();
    const x = Math.max(8, Math.min(window.innerWidth - box.width - 8, r.left + r.width / 2 - box.width / 2));
    const above = r.top - box.height - 10;
    const y = above > 8 && portrait() ? above : Math.min(window.innerHeight - box.height - 8, r.bottom + 10);
    // the side panels are zoomed on tall screens, and the popover sits inside one
    const zoom = pop.currentCSSZoom ?? 1;
    pop.style.left = `${x / zoom}px`;
    pop.style.top = `${y / zoom}px`;
    button.setAttribute('aria-expanded', 'true');
    this.popover = pop;
    this.popoverFor = button;
    window.addEventListener('pointerdown', this.outside, true);
    window.addEventListener('keydown', this.escape, true);
  }

  private outside = (e: Event): void => {
    const target = e.target as Node;
    if (!this.popover?.contains(target) && !this.popoverFor?.contains(target)) this.closePopover();
  };
  private escape = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    const back = this.popoverFor;
    this.closePopover();
    back?.focus();
  };

  closePopover(): void {
    window.removeEventListener('pointerdown', this.outside, true);
    window.removeEventListener('keydown', this.escape, true);
    this.popover?.remove();
    this.popoverFor?.setAttribute('aria-expanded', 'false');
    this.popover = null;
    this.popoverFor = null;
  }
}
