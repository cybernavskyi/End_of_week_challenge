// Pause, settings, help and the workshop.
import { type Meta, type RunState, type ThemeId, type WorkshopItem } from '../../contracts';
import { workshop } from '../../core/meta';
import { h, svg, type Child } from '../dom';
import { LANGS, t, type Lang } from '../i18n';
import { charmIcon, pearlIcon, ui, upgradeIcon } from '../icons';
import { type Settings } from '../save';
import { openDialog } from './dialog';

type Do = () => void;

export function helpDialog(): void {
  const d = t().help;
  openDialog({
    title: d.title,
    wide: true,
    body: () => [
      h('ol', { class: 'how' }, ...d.steps.map((s) => h('li', {}, h('span', {}, s)))),
      h('h3', {}, d.keysTitle),
      h('p', {}, d.keys),
      h('h3', {}, d.mathsTitle),
      h('p', {}, d.maths),
      h('a', { class: 'proof', href: 'validation.html', target: '_blank', rel: 'noopener' }, d.proof),
    ],
  });
}

function toggle(label: string, on: boolean, change: (on: boolean) => void, note?: string): HTMLElement {
  const box = h('input', { type: 'checkbox', role: 'switch', checked: on, onchange: () => change(box.checked) });
  return h('label', { class: 'switch' }, h('span', {}, h('b', {}, label), note && h('small', {}, note)), box, h('i', { 'aria-hidden': 'true' }));
}

export function settingsDialog(s: Settings, calm: boolean, o: { lang: (l: Lang) => void; sound: (on: boolean) => void; calm: (on: boolean) => void }): void {
  const d = t().options;
  openDialog({
    title: t().settings,
    body: (close) => [
      h(
        'fieldset',
        { class: 'langs' },
        h('legend', {}, d.language),
        ...LANGS.map(({ id, name }) =>
          h('button', { class: `btn small${id === s.lang ? '' : ' quiet'}`, type: 'button', lang: id, 'aria-pressed': String(id === s.lang), onclick: () => {
            if (id === s.lang) return;
            close();
            o.lang(id);
          } }, name),
        ),
      ),
      toggle(d.sound, s.sound, o.sound),
      toggle(d.motion, calm, o.calm, d.motionText),
    ],
  });
}

export function pauseDialog(run: RunState, o: { label: string; help: Do; settings: Do; giveUp: Do; title: Do }): void {
  const d = t();
  openDialog({
    title: d.menu.title,
    body: (close) => {
      const item = (label: string, act: Do, cls = 'quiet', shut = true): HTMLElement =>
        h('button', { class: `btn ${cls}`, type: 'button', onclick: () => {
          if (shut) close();
          act();
        } }, label);
      return [
        h(
          'div',
          { class: 'menu-list' },
          item(d.menu.resume, () => undefined, ''),
          item(d.howTo, o.help, 'quiet', false),
          item(d.settings, o.settings, 'quiet', false),
          item(d.toTitle, o.title),
          item(d.menu.giveUp, () => confirmGiveUp(run, o.giveUp), 'quiet warn'),
        ),
        h('p', { class: 'muted seed' }, o.label),
      ];
    },
  });
}

/** a new run while another is unfinished */
export function confirmNewRun(run: RunState, start: Do): void {
  const d = t();
  openDialog({
    title: d.menu.newAsk,
    body: (close) => [
      h('p', {}, d.menu.newText(d.pearlCount(run.earned))),
      h(
        'div',
        { class: 'menu-list' },
        h('button', { class: 'btn', type: 'button', onclick: () => {
          close();
          start();
        } }, d.menu.newStart),
        h('button', { class: 'btn quiet', type: 'button', onclick: close }, d.menu.newKeep),
      ),
    ],
  });
}

export function confirmGiveUp(run: RunState, giveUp: Do): void {
  const d = t();
  openDialog({
    title: d.menu.giveUpAsk,
    body: (close) => [
      h('p', {}, d.menu.giveUpText(d.pearlCount(run.earned))),
      h(
        'div',
        { class: 'menu-list' },
        h('button', { class: 'btn', type: 'button', onclick: close }, d.menu.keep),
        h('button', { class: 'btn quiet warn', type: 'button', onclick: () => {
          close();
          giveUp();
        } }, d.menu.giveUp),
      ),
    ],
  });
}

const SWATCH: Record<ThemeId, [string, string, string]> = {
  lagoon: ['#a6e4ea', '#ff8f7a', '#5fcdd6'],
  sherbet: ['#ffc9c2', '#ff8db4', '#7fdcc0'],
  meadow: ['#c3e694', '#ffc531', '#7fcf74'],
  dusk: ['#eeb0d2', '#ff9557', '#a68ae8'],
};

export function workshopDialog(o: { meta: () => Meta; buy: (item: WorkshopItem) => boolean; theme: (id: ThemeId) => void; onClose: Do }): void {
  const d = t();
  const s = d.shopfront;
  const body = h('div', { class: 'workshop' });
  const draw = (): void => {
    const meta = o.meta();
    const items = workshop(meta);
    const row = (icon: Child, name: string, text: string, sub: string | null, action: Child): HTMLElement =>
      h('li', { class: 'ware' }, icon, h('div', {}, h('b', {}, name), h('span', {}, text), sub && h('small', {}, sub)), action);
    const buy = (item: WorkshopItem, name: string, price: number): HTMLElement =>
      h('button', { class: 'btn small price-tag', type: 'button', 'data-id': `${item.type}-${item.id}`, disabled: price > meta.bank, 'aria-label': d.shop.buy(name, d.pearlCount(price)), onclick: () => {
        if (!o.buy(item)) return;
        draw();
        const again = body.querySelector<HTMLElement>(`[data-id="${item.type}-${item.id}"]:not([disabled])`);
        (again ?? body.closest<HTMLElement>('.dialog'))?.focus();
      } }, svg(pearlIcon), String(price));
    const owned = (text: string): HTMLElement => h('span', { class: 'owned' }, svg(ui.check), text);
    const list = (type: WorkshopItem['type']): HTMLElement =>
      h('ul', { class: 'wares' }, ...items.filter((i) => i.type === type).map((item) => {
        if (item.type === 'upgrade') {
          const u = d.upgrade[item.id];
          return row(svg(upgradeIcon[item.id]), u.name, u.text, item.max > 1 ? s.level(item.level, item.max) : null, item.price === null ? owned(item.max > 1 ? s.max : s.owned) : buy(item, u.name, item.price));
        }
        if (item.type === 'charm') return row(svg(charmIcon[item.id]), d.charm[item.id].name, d.charm[item.id].text, null, item.owned ? owned(s.owned) : buy(item, d.charm[item.id].name, item.price));
        const [a, b, c] = SWATCH[item.id];
        const chip = h('span', { class: 'swatch', style: `--a:${a};--b:${b};--c:${c}`, 'aria-hidden': 'true' });
        const use = meta.theme === item.id
          ? owned(s.using)
          : h('button', { class: 'btn small quiet', type: 'button', 'aria-label': `${s.use}: ${d.theme[item.id]}`, onclick: () => {
              o.theme(item.id);
              draw();
              body.closest<HTMLElement>('.dialog')?.focus();
            } }, s.use);
        return row(chip, d.theme[item.id], '', null, item.owned ? use : buy(item, d.theme[item.id], item.price));
      }));
    body.replaceChildren(
      h('p', { class: 'bank', 'aria-live': 'polite' }, h('span', {}, s.bank), svg(pearlIcon), h('b', { class: 'num' }, String(meta.bank))),
      h('p', { class: 'muted' }, s.text),
      h('h3', {}, s.upgrades),
      list('upgrade'),
      h('h3', {}, s.charms),
      list('charm'),
      h('h3', {}, s.themes),
      list('theme'),
    );
  };
  draw();
  openDialog({ title: s.title, wide: true, onClose: o.onClose, body: () => [body] });
}
