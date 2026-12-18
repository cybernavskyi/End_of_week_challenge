// buildSheet: the cuts of a net to a finished sheet. Pure: no DOM, runs in Node tests.
import { type Cuts, type Sheet, type SheetOptions, type Solid } from '../contracts';
import { layoutSheet } from './layout';
import { drawSheet } from './svg';

/** The net these cuts make, with its glue tabs, fitted to the paper; null when the cuts are not a net. */
export function buildSheet(solid: Solid, cuts: Cuts, options: SheetOptions): Sheet | null {
  const layout = layoutSheet(solid, cuts, options.paper);
  if (!layout) return null;
  return {
    svg: drawSheet(layout, solid.name, options.style),
    paper: options.paper,
    style: options.style,
    widthMm: layout.widthMm,
    heightMm: layout.heightMm,
    landscape: layout.landscape,
    edgeMm: layout.edgeMm,
    faceCount: layout.faces.length,
    tabCount: layout.tabs.length,
    overlaps: layout.overlapping.size > 0,
  };
}
