// Nets whose shortest length is known without a computer search, each with the reason.

import type { Vec2 } from '../contracts';

export interface Case {
  name: string;
  /** the known length, as a reader would write it */
  formula: string;
  length: number;
  /** where the known length comes from */
  source: string;
  pins: Vec2[];
}

const S3 = Math.sqrt(3);
const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** A regular polygon with sides of length 1. */
function polygon(n: number): Vec2[] {
  const r = 0.5 / Math.sin(Math.PI / n);
  const start = Math.PI / 2 + (n % 2 ? 0 : Math.PI / n);
  return Array.from({ length: n }, (_, i) => ({ x: r * Math.cos(start + (2 * Math.PI * i) / n), y: r * Math.sin(start + (2 * Math.PI * i) / n) }));
}

export const CASES: readonly Case[] = [
  {
    name: 'Equal triangle, side 1',
    formula: '√3',
    length: S3,
    source: 'The Fermat point: three films of 1/√3 meet in the middle at 120 degrees.',
    pins: polygon(3),
  },
  {
    name: 'The same with a pin in the middle',
    formula: '√3',
    length: S3,
    source: 'The middle pin stands on the Fermat point, so it costs nothing extra.',
    pins: [...polygon(3), { x: 0, y: 0 }],
  },
  {
    name: 'Triangle with sides 3, 4 and 5',
    formula: '√(25 + 12√3)',
    length: Math.sqrt(25 + 12 * S3),
    source: 'The Fermat point again: length² = (a² + b² + c²)/2 + 2√3 × area.',
    pins: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 0, y: 3 }],
  },
  {
    name: 'Flat triangle',
    formula: '2√9.25',
    length: 2 * Math.sqrt(9.25),
    source: 'An angle of 120 degrees or more leaves no room for a junction: the two short sides are the net.',
    pins: [{ x: -3, y: 0 }, { x: 0, y: 0.5 }, { x: 3, y: 0 }],
  },
  {
    name: 'Square, side 1',
    formula: '1 + √3',
    length: 1 + S3,
    source: 'The classic four-town puzzle: two junctions, every angle 120 degrees.',
    pins: polygon(4),
  },
  {
    name: 'Oblong, 1 by 1.35',
    formula: '1.35 + √3',
    length: 1.35 + S3,
    source: 'Long side plus √3 times the short side. The other arrangement rests too, and is longer.',
    pins: [{ x: 0, y: 0 }, { x: 1.35, y: 0 }, { x: 1.35, y: 1 }, { x: 0, y: 1 }],
  },
  {
    name: 'Regular pentagon, side 1',
    formula: '1/(2 sin 36°) + (cot 36° + √3) sin 78°',
    length: 0.5 / Math.sin(rad(36)) + (1 / Math.tan(rad(36)) + S3) * Math.sin(rad(78)),
    source: 'Melzak’s construction: pairs of pins are replaced by the tips of equal triangles until one straight line is left.',
    pins: polygon(5),
  },
  {
    name: 'Regular hexagon, side 1',
    formula: '5',
    length: 5,
    source: 'Five of the six sides. Jarník and Kössler proved in 1934 that junctions cannot help here.',
    pins: polygon(6),
  },
  {
    name: 'Regular octagon, side 1',
    formula: '7',
    length: 7,
    source: 'Seven of the eight sides. Du, Hwang and Weng proved in 1987 that this holds for 7 to 12 sides as well.',
    pins: polygon(8),
  },
];
