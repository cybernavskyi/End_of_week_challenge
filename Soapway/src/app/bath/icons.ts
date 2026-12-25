// Small pictures of the Bath: its tools, and thumbnails of the ready-made trays.
import { type PresetId, preset } from './tray';

const INK = 'var(--ink)';
const CANDY = ['#ff8a73', '#ffd45c', '#5fd3cf', '#c9a6f5', '#8bd672'];
const wrap = (body: string): string =>
  `<svg viewBox="0 0 48 48" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const toolIcon = {
  soap: wrap(`<path d="M10 37L24 25 38 37M24 25V9" stroke-width="8"/><path d="M10 37L24 25 38 37M24 25V9" stroke="#8fe3e6" stroke-width="3.500"/><g fill="#ff8a73"><circle cx="24" cy="9" r="5"/><circle cx="10" cy="37" r="5"/><circle cx="38" cy="37" r="5"/></g>`),
  pins: wrap(`<path d="M20 20h8v18h-8z" fill="#fff"/><path d="M20 26l8-3M20 33l8-3" stroke="#ff8a73"/><path d="M15 42a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" fill="#ff8a73"/><circle cx="24" cy="13" r="9" fill="#ff8a73"/><path d="M20 11a4 4 0 0 1 3-2.500" stroke="#fff"/>`),
  thorns: wrap(`<path d="M24 4v8M24 36v8M4 24h8M36 24h8M10 10l6 6M32 32l6 6M38 10l-6 6M16 32l-6 6"/><circle cx="24" cy="24" r="12" fill="#c98b5a"/><path d="M20 23v1.500M28 23v1.500"/>`),
};

const line = (body: string): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
export const linkIcon = line('<path d="M10 14a4.500 4.500 0 0 0 6.500 0l3-3a4.600 4.600 0 0 0-6.500-6.500l-1 1"/><path d="M14 10a4.500 4.500 0 0 0-6.500 0l-3 3a4.600 4.600 0 0 0 6.500 6.500l1-1"/>');

/** a tray seen from above, with its pins */
export function thumb(id: PresetId): string {
  const tray = '<rect x="3" y="3" width="42" height="42" rx="11" fill="var(--accent-soft)"/>';
  if (id === 'random') {
    const dots = [[15, 15], [33, 15], [24, 24], [15, 33], [33, 33]];
    return wrap(`<rect x="5" y="5" width="38" height="38" rx="10" fill="#fff"/><g fill="${INK}" stroke="none">${dots.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.800"/>`).join('')}</g>`);
  }
  const { pins } = preset(id);
  const r = pins.length > 8 ? 3.2 : 4;
  return wrap(tray + pins.map((p, i) => `<circle cx="${(24 + p.x * 3.2).toFixed(1)}" cy="${(24 - p.y * 3.2).toFixed(1)}" r="${r}" fill="${CANDY[i % CANDY.length]!}" stroke-width="2"/>`).join(''));
}
