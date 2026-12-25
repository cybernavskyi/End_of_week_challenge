// The panels between boards, each a plain element built from the state it is given.
import { type Board, type BoardResult, type Door, type DoorKind, type Meta, type RunState } from '../../contracts';
import { BOSS_PEARLS, GRADE_PEARLS, SHOP_SOAP, THORNS_PEARLS } from '../../core/tuning';
import { type DailyBest, type Mark } from '../daily';
import { h, svg, type Child } from '../dom';
import { cost, num, short, t } from '../i18n';
import { charmIcon, doorIcon, pearlIcon, soapIcon, ui } from '../icons';

type Do = () => void;
const button = (label: string, onclick: Do, cls = ''): HTMLButtonElement => h('button', { class: `btn ${cls}`.trim(), type: 'button', onclick }, label);
const springy = (el: HTMLElement, i: number): HTMLElement => {
  el.style.setProperty('--i', String(i));
  return el;
};

// ---------------------------------------------------------------- title

const LETTERS = ['#ff8a73', '#ffd45c', '#8bd672', '#5fd3cf', '#a6b8ff', '#ffb0cc', '#ffb35c'];

export function titleScreen(o: {
  meta: Meta;
  saved: RunState | null;
  steps: number;
  seed: number | null;
  depth: number;
  sound: boolean;
  /** the small line on the daily button */
  daily: string;
  playDaily: Do;
  bath: Do;
  play: Do;
  resume: Do;
  workshop: Do;
  help: Do;
  settings: Do;
  toggleSound: Do;
  setDepth: (d: number) => void;
}): HTMLElement {
  const d = t();
  const logo = h('h1', { class: 'logo', 'aria-label': 'Soapway' }, ...[...'Soapway'].map((ch, i) => {
    const s = h('span', { 'aria-hidden': 'true', style: `--c:${LETTERS[i]}` }, ch);
    return springy(s, i);
  }));
  const rules = Object.values(d.depth.rules).slice(0, o.depth).join(', ');
  const depth = o.meta.depthOpen > 0 && h(
    'div',
    { class: 'depth card' },
    h('button', { class: 'round', type: 'button', 'aria-label': d.depth.less, disabled: o.depth === 0, onclick: () => o.setDepth(o.depth - 1) }, svg(ui.minus)),
    h('div', { 'aria-live': 'polite' }, h('b', {}, `${d.depth.label} ${o.depth}`), h('small', {}, rules ? rules[0]!.toUpperCase() + rules.slice(1) : d.depth.base)),
    h('button', { class: 'round', type: 'button', 'aria-label': d.depth.more, disabled: o.depth >= o.meta.depthOpen, onclick: () => o.setDepth(o.depth + 1) }, svg(ui.plus)),
  );
  const playText = o.seed !== null ? d.playSeed(o.seed) : o.saved ? d.newRun : d.play;
  const resume = o.saved && h('button', { class: 'btn big', type: 'button', onclick: o.resume }, h('span', {}, d.continueRun), h('small', {}, d.continueAt(Math.min(o.saved.step + 1, o.steps), o.steps)));
  return h(
    'main',
    { class: `title${o.saved ? ' saved' : ''}` },
    h('div', { class: 'title-top' }, logo, h('p', { class: 'tagline' }, d.tagline)),
    h(
      'div',
      { class: 'title-menu' },
      resume,
      !o.saved && button(playText, o.play, 'big'),
      depth,
      h(
        'div',
        { class: `title-row${o.saved ? ' four' : ''}` },
        o.saved && button(playText, o.play, 'quiet'),
        h('button', { class: 'btn quiet daily', type: 'button', onclick: o.playDaily }, h('span', {}, d.daily.name), h('small', {}, o.daily)),
        h('button', { class: 'btn quiet bath', type: 'button', onclick: o.bath }, h('span', {}, d.bath.name), h('small', {}, d.bath.text)),
        h('button', { class: 'btn quiet workshop-door', type: 'button', onclick: o.workshop }, h('span', {}, d.workshop), o.meta.bank > 0 && h('span', { class: 'tag' }, svg(pearlIcon), String(o.meta.bank))),
      ),
    ),
    h(
      'div',
      { class: 'title-corner' },
      h('button', { class: 'round', type: 'button', 'aria-label': d.howTo, title: d.howTo, onclick: o.help }, svg(ui.help)),
      h('button', { class: 'round', type: 'button', 'aria-label': o.sound ? d.sound.on : d.sound.off, onclick: o.toggleSound }, svg(o.sound ? ui.soundOn : ui.soundOff)),
      h('button', { class: 'round', type: 'button', 'aria-label': d.settings, onclick: o.settings }, svg(ui.gear)),
    ),
  );
}

// ---------------------------------------------------------------- the result of a board

export const STARS = { perfect: 3, great: 2, good: 1, rough: 0 } as const;

/** where the pearls came from; nothing to say when it was the net alone */
function pearlSplit(r: BoardResult, kind: DoorKind | undefined): string | null {
  const { split } = t().result;
  const net = GRADE_PEARLS[r.grade];
  const boss = kind === 'boss' ? BOSS_PEARLS : 0;
  const thorns = kind === 'thorns' ? THORNS_PEARLS : 0;
  const parts = ([[split.net, net], [split.boss, boss], [split.thorns, thorns], [split.pins, r.pearls - net - boss - thorns]] as const).filter(([, n]) => n > 0);
  return parts.length > 1 ? parts.map(([name, n]) => `${name}\u00a0${n}`).join(' · ') : null;
}

export function resultSheet(r: BoardResult, kind: DoorKind | undefined, lost: boolean, go: Do): HTMLElement {
  const d = t();
  const split = pearlSplit(r, kind);
  const stars = STARS[r.grade];
  const row = (label: string, value: string, cls = ''): HTMLElement => h('div', { class: `row ${cls}`.trim() }, h('dt', {}, label), h('dd', {}, value));
  return h(
    'section',
    { class: `sheet card grade-${r.grade}`, 'aria-labelledby': 'grade' },
    !lost && h('div', { class: 'stars', role: 'img', 'aria-label': d.result.stars(stars) }, ...[0, 1, 2].map((i) => springy(svg(ui.star, `star${i < stars ? ' on' : ''}`), i))),
    h('h2', { id: 'grade', tabindex: -1 }, lost ? d.end.lost : d.grade[r.grade]),
    h('p', { class: 'muted' }, lost ? d.result.dry : d.gradeText[r.grade]),
    h(
      'dl',
      { class: 'rows' },
      row(d.result.yours, num(r.length)),
      row(d.result.best, num(r.best), 'gold'),
      row(d.result.waste, num(r.waste)),
      r.paid >= 0.005 && row(d.result.paid, `−${num(r.paid)}`, 'minus'),
      r.refund >= 0.005 && row(d.result.refund, `+${num(r.refund)}`, 'plus'),
    ),
    r.saved && h('p', { class: 'note' }, svg(charmIcon.wind), d.result.saved),
    !lost && h('p', { class: 'earned' }, svg(pearlIcon), h('b', { class: 'num', 'data-count': r.pearls }, `+${r.pearls}`)),
    !lost && split && h('p', { class: 'split' }, split),
    button(lost ? d.result.seeRun : d.result.next, go),
  );
}

// ---------------------------------------------------------------- choices

const frame = (cls: string, title: string, text: string | null, ...body: Child[]): HTMLElement =>
  h('main', { class: `panel ${cls}` }, h('h2', { tabindex: -1 }, title), text && h('p', { class: 'lead' }, text), ...body);

export function doorsScreen(doors: readonly Door[], choose: (i: number) => void): HTMLElement {
  const d = t();
  const cards = doors.map((door, i) => {
    const s = door.spec;
    return springy(
      h(
        'button',
        { class: `pick door door-${door.kind}`, type: 'button', onclick: () => choose(i) },
        svg(doorIcon[door.kind], 'icon large'),
        h('b', {}, d.door[door.kind].name),
        h('span', { class: 'pick-text' }, d.door[door.kind].text),
        s && h('span', { class: 'tags' }, h('span', { class: 'tag' }, d.doors.pins(s.pins)), s.thorns > 0 && h('span', { class: 'tag' }, d.doors.thorns(s.thorns)), s.pearls > 0 && h('span', { class: 'tag' }, d.doors.pearls(s.pearls))),
      ),
      i,
    );
  });
  const only = doors.length === 1 && doors[0]!.kind === 'boss';
  return frame('doors', only ? d.doors.bossTitle : d.doors.title, null, h('div', { class: `picks n${doors.length}` }, ...cards));
}

export function charmScreen(run: RunState, take: (i: number | null) => void): HTMLElement {
  const d = t();
  const cards = run.offer.map((id, i) =>
    springy(
      h('button', { class: 'pick', type: 'button', onclick: () => take(i) }, svg(charmIcon[id], 'icon large'), h('b', {}, d.charm[id].name), h('span', { class: 'pick-text' }, d.charm[id].text)),
      i,
    ),
  );
  return frame('charm-pick', d.charmPick.title, d.charmPick.text, h('div', { class: `picks n${run.offer.length}` }, ...cards), button(d.charmPick.none, () => take(null), 'quiet'));
}

export function shopScreen(run: RunState, o: { buy: (i: number) => void; leave: Do }): HTMLElement {
  const d = t();
  const items = run.shop.map((item, i) => {
    const soap = item.charm === 'soap';
    const what = item.charm === 'soap' ? { name: d.shop.soap.name, text: d.shop.soap.text(short(SHOP_SOAP)) } : d.charm[item.charm];
    const poor = !item.sold && item.price > run.pearls;
    const full = soap && run.tank >= run.tankMax;
    const price = item.sold ? d.shop.sold : String(item.price);
    return springy(
      h(
        'div',
        { class: `pick good${item.sold ? ' sold' : ''}` },
        svg(item.charm === 'soap' ? soapIcon : charmIcon[item.charm], 'icon large'),
        h('b', {}, what.name),
        h('span', { class: 'pick-text' }, what.text),
        h(
          'button',
          { class: 'btn small price-tag', type: 'button', disabled: item.sold || poor || full, 'aria-label': item.sold ? `${what.name}: ${d.shop.sold}` : d.shop.buy(what.name, d.pearlCount(item.price)), onclick: () => o.buy(i) },
          !item.sold && svg(pearlIcon),
          price,
        ),
        !item.sold && (full || poor) && h('small', { class: 'muted' }, full ? d.shop.full : d.shop.poor),
      ),
      i,
    );
  });
  return frame('shop', d.shop.title, d.shop.text, h('div', { class: `picks n${items.length}` }, ...items), button(d.shop.leave, o.leave, 'quiet'));
}

export function springScreen(run: RunState, leave: Do): HTMLElement {
  const d = t();
  return frame('spring', d.spring.title, null, springy(h('div', { class: 'card splash' }, svg(doorIcon.spring, 'icon huge'), h('b', { class: 'num huge-num' }, `+${short(run.sprung)}`), h('p', {}, d.spring.text(d.soapAmount(short(run.sprung))))), 0), button(d.spring.leave, leave));
}

/** the daily run board by board, in groups of four */
function marksRow(marks: readonly Mark[]): HTMLElement {
  const d = t();
  return h('ol', { class: 'marks', 'aria-label': d.daily.marks }, ...marks.map((m) => {
    const name = m === 'lost' ? d.daily.lost : d.grade[m];
    return h('li', { class: `mark ${m}`, title: name }, h('span', { class: 'sr-only' }, name), m === 'lost' ? svg(ui.close) : svg(ui.star));
  }));
}

/** copy() gives null when it worked, else the text for the player to copy by hand */
function copyRow(copy: () => Promise<string | null>): HTMLElement {
  const d = t().daily;
  const label = h('span', { 'aria-live': 'polite' }, d.copy);
  const box = h('div', { class: 'copy' });
  const press = async (): Promise<void> => {
    const left = await copy();
    if (left === null) {
      label.textContent = d.copied;
      window.setTimeout(() => (label.textContent = d.copy), 2500);
      return;
    }
    const area = h('textarea', { readonly: true, rows: 4, 'aria-label': d.copyFail });
    area.value = left;
    box.replaceChildren(h('p', {}, d.copyFail), area);
    area.focus();
    area.select();
  };
  box.append(h('button', { class: 'btn small', type: 'button', onclick: () => void press() }, label));
  return box;
}

export function endScreen(run: RunState, o: { gaveUp: boolean; opened: number | null; steps: number; label: string; daily: { best: DailyBest; copy: () => Promise<string | null> } | null; again: Do; workshop: Do; title: Do }): HTMLElement {
  const d = t();
  const won = run.phase === 'won';
  const stat = (label: string, value: string): HTMLElement => h('div', { class: 'stat' }, h('dd', { class: 'num' }, value), h('dt', {}, label));
  return frame(
    `end ${won ? 'won' : 'lost'}`,
    won ? d.end.won : o.gaveUp ? d.end.gaveUp : d.end.lost,
    won ? d.end.wonText : o.gaveUp ? d.end.gaveUpText : d.end.lostText,
    springy(
      h(
        'div',
        { class: 'card end-card' },
        won && !o.daily && h('div', { class: 'stars' }, ...[0, 1, 2].map((i) => springy(svg(ui.star, 'star on'), i))),
        h('div', { class: 'banked' }, svg(pearlIcon), h('b', { class: 'num', 'data-count': run.earned }, `+${run.earned}`), h('span', {}, d.end.banked)),
        o.opened !== null && h('p', { class: 'note' }, d.depth.opened(o.opened)),
        h('dl', { class: 'stats' }, stat(d.end.boards, `${run.step} / ${o.steps}`), stat(d.end.perfects, String(run.perfects)), stat(d.end.streak, String(run.bestStreak))),
        o.daily && marksRow(o.daily.best.marks),
        o.daily && copyRow(o.daily.copy),
        h('p', { class: 'muted seed' }, o.label),
      ),
      0,
    ),
    h('div', { class: 'end-row' }, button(d.end.again, o.again), button(d.workshop, o.workshop, 'quiet'), button(d.toTitle, o.title, 'quiet')),
  );
}

export function brokenScreen(title: string, text: string, action: Child): HTMLElement {
  return h('main', { class: 'panel broken' }, h('div', { class: 'card end-card' }, h('h1', { class: 'plain' }, title), h('p', {}, text), action));
}

/** which lesson line goes with a board */
export const lessonTip = (board: Board): string | null => (board.spec.lesson ? t().lessons[board.spec.lesson] : null);
export const price = (n: number): string => `−${cost(n)}`;
