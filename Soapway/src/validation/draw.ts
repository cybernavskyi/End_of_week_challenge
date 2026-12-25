// The drawings of the proof page: small nets and two bar charts, as plain SVG.

import type { Solution } from '../contracts';

const NS = 'http://www.w3.org/2000/svg';

function el(name: string, set: Record<string, string | number>, text?: string): SVGElement {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(set)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
}

/** A net with its pins large and its junctions small. */
export function drawNet(net: Solution, label: string): SVGElement {
  const xs = net.nodes.map((p) => p.x);
  const ys = net.nodes.map((p) => p.y);
  const [left, right, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.min(170 / Math.max(right - left, 1e-6), 96 / Math.max(high - low, 1e-6));
  const at = (i: number) => ({ x: 110 + (net.nodes[i]!.x - (left + right) / 2) * k, y: 65 - (net.nodes[i]!.y - (low + high) / 2) * k });
  const svg = el('svg', { viewBox: '0 0 220 130', role: 'img', 'aria-label': label });
  for (const [width, colour] of [[9, '#0f3d4c'], [5, '#7fe0dd']] as const) {
    for (const [a, b] of net.edges) {
      svg.append(el('line', { x1: at(a).x, y1: at(a).y, x2: at(b).x, y2: at(b).y, stroke: colour, 'stroke-width': width, 'stroke-linecap': 'round' }));
    }
  }
  net.nodes.forEach((_, i) => {
    const pin = i < net.nodes.length - net.junctions;
    svg.append(el('circle', { cx: at(i).x, cy: at(i).y, r: pin ? 9 : 4.5, fill: pin ? '#ff9078' : '#ffffff', stroke: '#0f3d4c', 'stroke-width': 2.5 }));
  });
  return svg;
}

export interface Bar {
  kind: 'near' | 'random';
  name: string;
  /** null: nothing to show, drawn as a dash */
  value: number | null;
  /** ends of the thin line, if any */
  range?: [number, number];
}

export interface Group {
  label: string;
  bars: Bar[];
}

/** Bars in groups from a zero line; `top` is the end of the scale, `step` the distance of its lines. */
export function drawBars(box: HTMLElement, groups: readonly Group[], o: { top: number; step: number; digits: number; axis: string; label: string }): void {
  const width = Math.max(260, box.clientWidth);
  const height = 220;
  const [left, right, over, under] = [34, 2, 18, 40];
  const plot = height - over - under;
  const y = (v: number) => over + plot * (1 - v / o.top);
  const svg = el('svg', { width, height, viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': o.label });
  for (let v = 0; v <= o.top + 1e-9; v += o.step) {
    svg.append(el('line', { class: 'grid', x1: left, x2: width - right, y1: y(v), y2: y(v) }));
    svg.append(el('text', { x: left - 6, y: y(v) + 4, 'text-anchor': 'end' }, String(Math.round(v * 10) / 10)));
  }
  const pitch = (width - left - right) / groups.length;
  const bar = Math.min(24, pitch / 2 - 4);
  // On a narrow page neighbouring numbers of three digits need a little more room than their bars.
  const apart = bar < 22 ? 2.5 : 0;
  groups.forEach((g, i) => {
    const middle = left + pitch * (i + 0.5);
    svg.append(el('text', { x: middle, y: height - under + 17, 'text-anchor': 'middle' }, g.label));
    g.bars.forEach((b, j) => {
      const x = middle + (j ? 1 : -1 - bar);
      const value = b.value ?? 0;
      const h = Math.max(0, y(0) - y(value));
      const r = Math.min(4, h);
      const shape = el('path', { class: b.kind, d: `M${x} ${y(0)}v${r - h}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}v${h - r}z` });
      const words = b.value === null ? '–' : b.value.toFixed(o.digits);
      shape.append(el('title', {}, `${g.label} pins, ${b.name}: ${b.value === null ? 'none' : `${words}%`}`));
      svg.append(shape);
      const centre = x + bar / 2;
      if (b.range) svg.append(el('line', { class: 'range', x1: centre, x2: centre, y1: y(b.range[0]), y2: y(b.range[1]) }));
      svg.append(el('text', { class: 'value', x: centre + (j ? apart : -apart), y: y(Math.max(value, b.range?.[1] ?? 0)) - 4, 'text-anchor': 'middle' }, words));
    });
  });
  svg.append(el('text', { x: left + (width - left - right) / 2, y: height - 5, 'text-anchor': 'middle' }, o.axis));
  box.replaceChildren(svg);
}
