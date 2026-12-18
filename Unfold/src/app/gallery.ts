// A gallery of nets for the chosen solid (plans/T06-gallery.md): a row of small pictures, one tap
// to cut the solid that way. The three small solids show every net they have; the six large ones
// show a few, with a button that deals more.
import './gallery.css';
import { type Cuts, type FlatNet, type Rng, type Solid, type SolidId, type Vec2 } from '../contracts';
import { flattenNet, getSolid, seededRng } from '../core';
import { allNets, sampleNets, shapeKey, type ShapedNet } from '../core/shapes';
import { type Store } from './store';

/** How many nets a large solid shows at a time. */
export const DEAL = 8;

/** A net with more faces than this is drawn with a finer line. */
const FINE_ABOVE = 20;

const SVG_NS = 'http://www.w3.org/2000/svg';

export interface Thumbnail {
  /** The box the net fills, with a little room round it: `min-x min-y width height`. */
  readonly viewBox: string;
  /** Every face as a closed outline, y down. */
  readonly d: string;
  /** The net's own box, in edge lengths, without the room round it. */
  readonly width: number;
  readonly height: number;
}

const fix = (x: number): string => {
  const s = x.toFixed(3);
  return s === '-0.000' ? '0.000' : s;
};

/**
 * The picture of a net: turned to the angle where the box round it is smallest, with the longer
 * side of that box level. Only the directions of the net's own sides are tried, which is where
 * the smallest box is.
 */
export function thumbnail(net: FlatNet, padding = 0.05): Thumbnail {
  const angles: number[] = [];
  for (const poly of net.polygons) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!;
      const b = poly[(i + 1) % poly.length]!;
      // a box is the same box after a quarter turn
      let angle = Math.atan2(b[1] - a[1], b[0] - a[0]) % (Math.PI / 2);
      if (angle < 0) angle += Math.PI / 2;
      if (angle > Math.PI / 2 - 1e-6) angle = 0;
      if (!angles.some((known) => Math.abs(known - angle) < 1e-6)) angles.push(angle);
    }
  }
  if (angles.length === 0) angles.push(0);
  angles.sort((p, q) => p - q);

  const turned = (angle: number): { points: Vec2[][]; minX: number; minY: number; w: number; h: number } => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const points = net.polygons.map((poly) =>
      poly.map((p): Vec2 => {
        // turned by -angle, so a side at `angle` comes level; y flipped for the screen
        const x = p[0] * c + p[1] * s;
        const y = p[0] * s - p[1] * c;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        return [x, y];
      }),
    );
    return { points, minX, minY, w: maxX - minX, h: maxY - minY };
  };

  let best = turned(angles[0]!);
  let bestAngle = angles[0]!;
  for (const angle of angles.slice(1)) {
    const next = turned(angle);
    if (next.w * next.h < best.w * best.h - 1e-6) {
      best = next;
      bestAngle = angle;
    }
  }
  if (best.h > best.w + 1e-6) best = turned(bestAngle + Math.PI / 2);

  const pad = Math.max(best.w, best.h) * padding;
  let d = '';
  for (const poly of best.points) {
    poly.forEach((p, i) => {
      d += `${i === 0 ? 'M' : 'L'}${fix(p[0])} ${fix(p[1])}`;
    });
    d += 'Z';
  }
  return {
    viewBox: `${fix(best.minX - pad)} ${fix(best.minY - pad)} ${fix(best.w + 2 * pad)} ${fix(best.h + 2 * pad)}`,
    d,
    width: best.w,
    height: best.h,
  };
}

/** A seed from a solid's id (FNV-1a), so the first nets dealt are the same on every visit. */
export function seedFor(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The line over the row: how many nets there are when the row has them all. */
export function captionFor(solid: Solid, complete: boolean, count: number): string {
  if (!complete) return 'A few nets';
  const name = solid.name.toLowerCase();
  return count === 2 ? `Both nets of the ${name}` : `All ${count} nets of the ${name}`;
}

/** The label of one picture, for a screen reader. */
export function labelFor(index: number, count: number): string {
  return `Net ${index + 1} of ${count}`;
}

function picture(net: FlatNet): SVGSVGElement {
  const t = thumbnail(net);
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', t.viewBox);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', t.d);
  path.setAttribute('vector-effect', 'non-scaling-stroke');
  svg.append(path);
  return svg;
}

export function mountGallery(container: HTMLElement, store: Store): void {
  const caption = document.createElement('p');
  caption.className = 'gallery-caption';
  const row = document.createElement('div');
  row.className = 'gallery-row';
  row.setAttribute('role', 'group');
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'gallery-more';
  more.textContent = 'More';
  more.setAttribute('aria-label', 'More nets');
  more.title = 'Deal other nets';
  container.replaceChildren(caption, row);

  let shownFor: SolidId | null = null;
  let complete = false;
  let nets: readonly ShapedNet[] = [];
  let buttons: HTMLButtonElement[] = [];
  let rng: Rng = seededRng(0);
  /** Shapes already dealt for this solid, so More brings new ones. */
  let dealt = new Set<string>();
  /** The cuts the pressed mark was last worked out for. */
  let markedFor: Cuts | null = null;

  const mark = (scroll: boolean): void => {
    const state = store.get();
    markedFor = state.cuts;
    const d = store.derived();
    const key = d.tree ? shapeKey(flattenNet(d.solid, d.tree)) : '';
    buttons.forEach((button, i) => {
      const on = nets[i]!.key === key;
      if ((button.getAttribute('aria-pressed') === 'true') !== on) button.setAttribute('aria-pressed', String(on));
      // on a phone the row scrolls sideways: bring the marked picture into it, and only sideways
      if (on && scroll && row.scrollWidth > row.clientWidth) {
        const left = button.offsetLeft - row.offsetLeft;
        if (left < row.scrollLeft) row.scrollLeft = Math.max(0, left - 8);
        else if (left + button.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = left + button.offsetWidth - row.clientWidth + 8;
      }
    });
  };

  const show = (solid: Solid, list: readonly ShapedNet[]): void => {
    nets = list;
    for (const button of buttons) button.remove();
    buttons = list.map((item, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'gallery-net';
      button.setAttribute('aria-label', labelFor(i, list.length));
      button.setAttribute('aria-pressed', 'false');
      if (item.overlaps) button.dataset.overlap = 'true';
      if (item.net.polygons.length > FINE_ABOVE) button.dataset.fine = 'true';
      button.append(picture(item.net));
      button.addEventListener('click', () => store.load(solid.id, item.cuts));
      return button;
    });
    // the More button stays where it is, so it keeps the focus when it is the one that was pressed
    if (more.parentNode === row) more.before(...buttons);
    else row.append(...buttons);
    row.scrollLeft = 0;
  };

  const draw = (id: SolidId): void => {
    shownFor = id;
    const solid = getSolid(id);
    const every = allNets(solid);
    complete = every !== null;
    rng = seededRng(seedFor(id));
    const list = every ?? sampleNets(solid, rng, DEAL);
    dealt = new Set(list.map((item) => item.key));
    caption.textContent = captionFor(solid, complete, list.length);
    row.setAttribute('aria-label', `${complete ? 'Nets' : 'Some nets'} of the ${solid.name.toLowerCase()}`);
    if (complete) more.remove();
    else if (more.parentNode !== row) row.append(more);
    show(solid, list);
  };

  more.addEventListener('click', () => {
    if (shownFor === null || complete) return;
    const solid = getSolid(shownFor);
    // after a great many deals, let old shapes back in
    if (dealt.size > 400) dealt = new Set();
    const list = sampleNets(solid, rng, DEAL, dealt);
    for (const item of list) dealt.add(item.key);
    show(solid, list);
    mark(false);
  });

  const sync = (): void => {
    const state = store.get();
    if (state.solidId !== shownFor) {
      draw(state.solidId);
      mark(true);
    } else if (state.cuts !== markedFor) {
      mark(true);
    }
  };
  store.subscribe(sync);
  sync();
}
