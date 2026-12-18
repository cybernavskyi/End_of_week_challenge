// The controls (architecture 2): solid chips, Classic, Shuffle, Rejoin all, the fold slider, the
// status line and the sheet panel. Everything is redrawn from the store.
import { SOLID_IDS, type Paper, type Sheet, type SheetStyle, type Solid, type SolidId } from '../contracts';
import { SOLID_LIST, countCuttings, getSolid } from '../core';
import { encodeAddress } from './address';
import { type Store, type TapResult } from './store';

export interface SheetTools {
  build(): Sheet | null;
  print(sheet: Sheet): void;
  save(sheet: Sheet, filename: string): void;
}

export interface Ui {
  /** Say what a tap on an edge did. */
  tapped(result: TapResult): void;
  /** Show a passing note in the status line. */
  say(text: string, tone: 'plain' | 'good' | 'warn'): void;
  /** Draw the controls again from the store: something outside it changed. */
  refresh(): void;
}

const el = <T extends HTMLElement>(id: string): T => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`missing #${id}`);
  return node as T;
};

/** A small wireframe of a solid, back edges dimmed. */
function icon(solid: Solid): string {
  const ax = 0.42;
  const ay = 0.55;
  const cx = Math.cos(ax);
  const sx = Math.sin(ax);
  const cy = Math.cos(ay);
  const sy = Math.sin(ay);
  // turn about y, then about x; the eye looks down -z
  const turn = (p: readonly [number, number, number]): [number, number, number] => {
    const x = p[0] * cy + p[2] * sy;
    const z0 = -p[0] * sy + p[2] * cy;
    const y = p[1] * cx - z0 * sx;
    const z = p[1] * sx + z0 * cx;
    return [x, y, z];
  };
  const points = solid.vertices.map(turn);
  let radius = 0;
  for (const p of points) radius = Math.max(radius, Math.hypot(p[0], p[1]));
  const k = 17 / radius;
  const facing = solid.normals.map((n) => turn(n)[2] > 0);
  let back = '';
  let front = '';
  for (const edge of solid.edges) {
    const a = points[edge.a]!;
    const b = points[edge.b]!;
    const d = `M${(20 + a[0] * k).toFixed(1)} ${(20 - a[1] * k).toFixed(1)}L${(20 + b[0] * k).toFixed(1)} ${(20 - b[1] * k).toFixed(1)}`;
    if (facing[edge.f0] || facing[edge.f1]) front += d;
    else back += d;
  }
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><path class="back" d="${back}"/><path class="front" d="${front}"/></svg>`;
}

const SHORT: Readonly<Record<SolidId, string>> = {
  tetrahedron: 'Tetra\u00adhedron',
  cube: 'Cube',
  octahedron: 'Octa\u00adhedron',
  dodecahedron: 'Dodeca\u00adhedron',
  icosahedron: 'Icosa\u00adhedron',
  cuboctahedron: 'Cubocta\u00adhedron',
  icosidodecahedron: 'Icosidodeca\u00adhedron',
  'truncated-icosahedron': 'Truncated icosa\u00adhedron',
  rhombicuboctahedron: 'Rhombicubocta\u00adhedron',
};

const group = (n: bigint): string => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

const SHAPES: Readonly<Record<number, readonly [string, string]>> = {
  3: ['triangle', 'triangles'],
  4: ['square', 'squares'],
  5: ['pentagon', 'pentagons'],
  6: ['hexagon', 'hexagons'],
};

/** "12 pentagons and 20 hexagons": the faces of a solid by their shape, fewest sides first. */
export function faceCensus(solid: Solid): string {
  const counts = new Map<number, number>();
  for (const face of solid.faces) counts.set(face.length, (counts.get(face.length) ?? 0) + 1);
  const parts = [...counts]
    .sort((a, b) => a[0] - b[0])
    .map(([sides, n]) => {
      const names = SHAPES[sides] ?? [`${sides}-gon`, `${sides}-gons`];
      return `${n} ${n === 1 ? names[0] : names[1]}`;
    });
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : (parts[0] ?? '');
}

/** `busy` is true while a ready-made net is still being cut: the status line then holds still. */
export function mountUi(store: Store, tools: SheetTools, busy: () => boolean = () => false): Ui {
  const status = el<HTMLParagraphElement>('status');
  const fact = el<HTMLParagraphElement>('fact');
  const chips = el<HTMLDivElement>('solids');
  const fold = el<HTMLInputElement>('fold');
  const preview = el<HTMLDivElement>('preview');
  const sheetNote = el<HTMLParagraphElement>('sheet-note');
  const sheetSummary = el<HTMLSpanElement>('sheet-summary');
  const sheetGroup = el<HTMLDetailsElement>('sheet-group');
  const printButton = el<HTMLButtonElement>('print');
  const saveButton = el<HTMLButtonElement>('save');
  const about = el<HTMLDialogElement>('about');

  // ---- the solid chips ----
  const chipFor = new Map<SolidId, HTMLButtonElement>();
  for (const item of SOLID_LIST) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chip';
    button.setAttribute('role', 'radio');
    button.dataset.solid = item.id;
    button.title = `${item.name} (${item.family})`;
    button.innerHTML = `${icon(getSolid(item.id))}<span>${SHORT[item.id]}</span>`;
    button.addEventListener('click', () => store.setSolid(item.id));
    chips.append(button);
    chipFor.set(item.id, button);
  }
  chips.addEventListener('keydown', (event) => {
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    const ends = event.key === 'Home' || event.key === 'End';
    if (!forward && !ends && event.key !== 'ArrowLeft' && event.key !== 'ArrowUp') return;
    const index = SOLID_IDS.indexOf(store.get().solidId);
    const next = ends
      ? SOLID_IDS[event.key === 'Home' ? 0 : SOLID_IDS.length - 1]!
      : SOLID_IDS[(index + (forward ? 1 : SOLID_IDS.length - 1)) % SOLID_IDS.length]!;
    store.setSolid(next);
    chipFor.get(next)?.focus();
    event.preventDefault();
  });

  // ---- buttons ----
  el<HTMLButtonElement>('classic').addEventListener('click', () => store.classic());
  el<HTMLButtonElement>('shuffle').addEventListener('click', () => store.shuffle());
  el<HTMLButtonElement>('reset').addEventListener('click', () => store.reset());
  fold.addEventListener('input', () => store.setFold(Number(fold.value)));
  el<HTMLButtonElement>('about-open').addEventListener('click', () => {
    about.showModal();
    about.scrollTop = 0;
  });
  /** The address of this net, from the store: the address bar follows a moment behind. */
  const link = (): string => `${location.origin}${location.pathname}${location.search}${encodeAddress(store.get().solidId, store.get().cuts)}`;
  el<HTMLButtonElement>('share').addEventListener('click', () => {
    const done = (ok: boolean): void => say(ok ? 'Link copied. It holds this solid and its cuts.' : 'Copy the address of this page: it holds this solid and its cuts.', 'good');
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(link()).then(() => done(true), () => done(false));
    else done(false);
  });
  about.addEventListener('click', (event) => {
    if (event.target === about) about.close();
  });
  for (const input of document.querySelectorAll<HTMLInputElement>('input[name="paper"]')) {
    input.addEventListener('change', () => input.checked && store.setPaper(input.value as Paper));
  }
  for (const input of document.querySelectorAll<HTMLInputElement>('input[name="style"]')) {
    input.addEventListener('change', () => input.checked && store.setStyle(input.value as SheetStyle));
  }
  let sheet: Sheet | null = null;
  printButton.addEventListener('click', () => sheet && tools.print(sheet));
  saveButton.addEventListener('click', () => {
    if (sheet) tools.save(sheet, `unfold-${store.get().solidId}-${sheet.paper}-${sheet.style}.svg`);
  });
  // on a wide screen the sheet is always open; on a phone it opens when asked for
  const wide = window.matchMedia('(min-width: 900px)');
  const fitSheet = (): void => {
    sheetGroup.open = wide.matches || sheetGroup.dataset.asked === '1';
  };
  sheetGroup.addEventListener('toggle', () => {
    if (wide.matches) return;
    sheetGroup.dataset.asked = sheetGroup.open ? '1' : '0';
    // on a phone the opened sheet is below the fold of the panel: bring it up
    if (sheetGroup.open) sheetGroup.scrollIntoView({ block: 'start', behavior: 'auto' });
  });
  wide.addEventListener('change', fitSheet);
  fitSheet();

  // ---- drawing from the store ----
  let note: { text: string; until: number; tone: string; solidId: SolidId; cuts: ReadonlySet<number> } | null = null;
  let noteTimer = 0;
  let sheetKey = '';
  let factFor: SolidId | null = null;

  const render = (): void => {
    const state = store.get();
    const d = store.derived();
    const name = d.solid.name.toLowerCase();

    for (const [id, button] of chipFor) {
      const on = id === state.solidId;
      button.setAttribute('aria-checked', String(on));
      button.tabIndex = on ? 0 : -1;
    }
    if (factFor !== state.solidId) {
      factFor = state.solidId;
      const s = d.solid;
      // on a phone the chips are one row that scrolls sideways: keep the chosen one in sight
      chipFor.get(state.solidId)?.scrollIntoView({ block: 'nearest', inline: 'center' });
      fact.textContent = `${faceCensus(s)}; ${s.edges.length} edges, ${s.vertices.length} corners. It can be cut open in ${group(countCuttings(s))} ways.`;
    }

    const open = d.tree !== null;
    fold.disabled = !open;
    if (document.activeElement !== fold) fold.value = String(state.fold);
    fold.style.setProperty('--fill', `${Math.round(Number(fold.value) * 100)}%`);

    const left = d.needed - state.cuts.size;
    let text: string;
    let tone = 'plain';
    // a passing note is about the state it was said in
    if (note && (note.solidId !== state.solidId || note.cuts !== state.cuts)) note = null;
    if (busy()) {
      text = `Cutting the ${name}.`;
    } else if (note && note.until > performance.now()) {
      text = note.text;
      tone = note.tone;
    } else if (open && d.overlapping.size > 0) {
      text = 'This net lies over itself: it cannot be cut from one sheet. Rejoin a magenta edge and cut another.';
      tone = 'warn';
    } else if (open && state.fold < 0.02) {
      text = `Folded shut: a net of the ${name}. Drag the slider to open it.`;
      tone = 'good';
    } else if (open) {
      text = `Open: a net of the ${name}. Tap a magenta edge to rejoin it, or print the sheet.`;
      tone = 'good';
    } else if (state.cuts.size === 0) {
      text = `Tap an edge to cut it. ${d.needed} cuts open the ${name}.`;
    } else {
      text = `${left} more ${left === 1 ? 'cut' : 'cuts'} to open the ${name}.${d.blocked.size > 0 ? ' Violet edges cannot be cut now.' : ''}`;
    }
    if (status.textContent !== text) status.textContent = text;
    status.dataset.tone = tone;

    for (const input of document.querySelectorAll<HTMLInputElement>('input[name="paper"]')) input.checked = input.value === state.paper;
    for (const input of document.querySelectorAll<HTMLInputElement>('input[name="style"]')) input.checked = input.value === state.style;

    // the sheet changes with the solid, the cuts and the options, not with the fold
    const key = `${state.solidId}|${[...state.cuts].sort((a, b) => a - b).join('.')}|${state.paper}|${state.style}`;
    if (key !== sheetKey) {
      sheetKey = key;
      sheet = open ? tools.build() : null;
      if (sheet) {
        preview.innerHTML = sheet.svg;
        const svg = preview.querySelector('svg');
        if (svg) {
          svg.removeAttribute('width');
          svg.removeAttribute('height');
          svg.setAttribute('role', 'img');
          svg.setAttribute('aria-label', `The net of the ${name} as it will print`);
        }
        preview.dataset.state = sheet.overlaps ? 'overlap' : 'ready';
        const paper = sheet.paper === 'letter' ? 'Letter' : 'A4';
        sheetNote.textContent = sheet.overlaps
          ? 'This net lies over itself. It prints, but it cannot be cut out in one piece.'
          : `Edge ${sheet.edgeMm.toFixed(0)} mm on ${paper}${sheet.landscape ? ', landscape' : ''}. ${sheet.faceCount} faces, ${sheet.tabCount} glue tabs.${sheet.edgeMm < 20 ? ' Small: fiddly to glue.' : ''}`;
        sheetSummary.textContent = sheet.overlaps ? 'overlaps' : 'ready to print';
      } else {
        preview.innerHTML = '<p class="empty">Open the solid to see its sheet.</p>';
        preview.dataset.state = 'empty';
        sheetNote.textContent = '';
        sheetSummary.textContent = '';
      }
      printButton.disabled = sheet === null;
      saveButton.disabled = sheet === null;
    }
  };

  /** Show a passing note in the status line. */
  function say(text: string, tone: string): void {
    note = { text, tone, until: performance.now() + 2400, solidId: store.get().solidId, cuts: store.get().cuts };
    window.clearTimeout(noteTimer);
    noteTimer = window.setTimeout(render, 2450);
    render();
  }

  store.subscribe(render);
  render();

  return {
    say,
    refresh: render,
    tapped(result) {
      if (result !== 'refused') {
        note = null;
        render();
        return;
      }
      const open = store.derived().tree !== null;
      say(open ? 'That edge is a fold of the net. Cutting it would let a piece fall off.' : 'That cut would let a piece fall off.', 'warn');
    },
  };
}
