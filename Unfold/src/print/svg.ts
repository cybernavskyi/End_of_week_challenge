// The sheet as an SVG document in millimetres: no script, no filter, no outside reference, and
// no style sheet, so it can also sit inside a page without its rules reaching anything else.
import { type Paper, type SheetStyle, type Vec2 } from '../contracts';
import { MARGIN_MM, type SheetLayout } from './layout';

export const PAPER_NAME: Readonly<Record<Paper, string>> = { letter: 'Letter', a4: 'A4' };

interface Palette {
  readonly face: string;
  readonly faceOver: string;
  readonly tab: string;
  readonly cut: string;
  readonly cutWidth: number;
  readonly fold: string;
  readonly foldWidth: number;
  readonly number: string;
  /** The width and opacity of the wider stroke drawn under each line; null for no glow. */
  readonly glow: { readonly width: number; readonly opacity: number } | null;
}

const PALETTES: Readonly<Record<SheetStyle, Palette>> = {
  // saves ink: nothing is filled but the tabs, and those only lightly
  plain: {
    face: '#ffffff',
    faceOver: '#ffc9c9',
    tab: '#e6e6e6',
    cut: '#000000',
    cutWidth: 0.3,
    fold: '#444444',
    foldWidth: 0.25,
    number: '#777777',
    glow: null,
  },
  // dark faces with glowing lines; the tabs stay light so the glue takes
  neon: {
    face: '#0d0818',
    faceOver: '#6a1030',
    tab: '#f1eaff',
    cut: '#ff3df0',
    cutWidth: 0.4,
    fold: '#3df5ff',
    foldWidth: 0.35,
    number: '#8e80bd',
    glow: { width: 1.3, opacity: 0.22 },
  },
};

/** A length in millimetres to a hundredth, without a trailing zero or a minus zero. */
function mm(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return (rounded === 0 ? 0 : rounded).toString();
}

const pointList = (points: readonly Vec2[]): string => points.map((p) => `${mm(p[0])},${mm(p[1])}`).join(' ');

const polyline = (points: readonly Vec2[]): string => points.map((p, i) => `${i === 0 ? 'M' : 'L'}${mm(p[0])} ${mm(p[1])}`).join('');

const escapeXml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The caption of a sheet: the solid, the edge on paper, the paper, and where it came from. */
export function captionOf(solidName: string, edgeMm: number, paper: Paper): string {
  return `${solidName} - edge ${Math.round(edgeMm)} mm - ${PAPER_NAME[paper]} - Unfold`;
}

export const OVERLAP_NOTE = 'overlaps itself: cannot be cut from one sheet';

export function drawSheet(layout: SheetLayout, solidName: string, style: SheetStyle): string {
  const p = PALETTES[style];
  const w = layout.widthMm;
  const h = layout.heightMm;
  const overlaps = layout.overlapping.size > 0;
  const caption = captionOf(solidName, layout.edgeMm, layout.paper);
  const font = 'Helvetica, Arial, sans-serif';
  const out: string[] = [];

  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${mm(w)}mm" height="${mm(h)}mm" viewBox="0 0 ${mm(w)} ${mm(h)}" role="img" data-style="${style}" data-paper="${layout.paper}">`,
    `<title>${escapeXml(caption)}</title>`,
    `<rect class="page" x="0" y="0" width="${mm(w)}" height="${mm(h)}" fill="#ffffff"/>`,
  );

  out.push(`<g class="tabs" fill="${p.tab}" stroke="none">`);
  for (const tab of layout.tabs) out.push(`<polygon class="tab" data-edge="${tab.edge}" points="${pointList(tab.points)}"/>`);
  out.push('</g>');

  out.push(`<g class="faces" fill="${p.face}" stroke="none">`);
  layout.faces.forEach((points, f) => {
    const over = layout.overlapping.has(f) ? ` data-overlap="true" fill="${p.faceOver}" fill-opacity="0.8"` : '';
    out.push(`<polygon class="face" data-face="${f}"${over} points="${pointList(points)}"/>`);
  });
  out.push('</g>');

  const foldPath = layout.folds.map(polyline).join('');
  const cutPath = layout.cutLines.map(polyline).join('');
  if (p.glow) {
    out.push(
      `<g class="glow" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="${mm(p.glow.width)}" stroke-opacity="${p.glow.opacity}">`,
      `<path stroke="${p.fold}" d="${foldPath}"/>`,
      `<path stroke="${p.cut}" d="${cutPath}"/>`,
      '</g>',
    );
  }
  const dash = Math.min(1.8, Math.max(0.7, layout.edgeMm * 0.07));
  out.push(
    `<path class="fold" fill="none" stroke="${p.fold}" stroke-width="${mm(p.foldWidth)}" stroke-dasharray="${mm(dash)} ${mm(dash * 0.7)}" d="${foldPath}"/>`,
    `<path class="cut" fill="none" stroke="${p.cut}" stroke-width="${mm(p.cutWidth)}" stroke-linecap="round" stroke-linejoin="round" d="${cutPath}"/>`,
  );

  out.push(`<g class="numbers" fill="${p.number}" font-family="${font}" font-size="${mm(layout.labelMm)}" text-anchor="middle">`);
  for (const label of layout.labels) {
    // the baseline is dropped a third of the size so the figure is centred on its point
    out.push(`<text class="number" data-edge="${label.edge}" x="${mm(label.at[0])}" y="${mm(label.at[1] + layout.labelMm * 0.35)}">${label.n}</text>`);
  }
  out.push('</g>');

  // the caption and a scale bar, inside the bottom margin
  const baseline = h - 4.6;
  const barRight = w - MARGIN_MM;
  const barLeft = barRight - 50;
  out.push(`<g class="caption" font-family="${font}" font-size="2.6" fill="#444444">`);
  const note = overlaps ? `<tspan class="warning" fill="#c4002b"> - ${OVERLAP_NOTE}</tspan>` : '';
  out.push(`<text x="${mm(MARGIN_MM)}" y="${mm(baseline)}">${escapeXml(caption)}${note}</text>`);
  out.push(
    `<path class="scale" fill="none" stroke="#000000" stroke-width="0.25" d="M${mm(barLeft)} ${mm(baseline - 1.4)}V${mm(baseline)}H${mm(barRight)}V${mm(baseline - 1.4)}"/>`,
    `<text x="${mm((barLeft + barRight) / 2)}" y="${mm(baseline - 1)}" text-anchor="middle">50 mm</text>`,
    '</g>',
    '</svg>',
  );
  return out.join('\n');
}
