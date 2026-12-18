import { describe, expect, it } from 'vitest';
import { faceCensus } from '../../../src/app/ui';
import { getSolid } from '../../../src/core';

describe('the faces of a solid by shape', () => {
  it('names them, fewest sides first', () => {
    expect(faceCensus(getSolid('cube'))).toBe('6 squares');
    expect(faceCensus(getSolid('tetrahedron'))).toBe('4 triangles');
    expect(faceCensus(getSolid('truncated-icosahedron'))).toBe('12 pentagons and 20 hexagons');
    expect(faceCensus(getSolid('rhombicuboctahedron'))).toBe('8 triangles and 18 squares');
    expect(faceCensus(getSolid('icosidodecahedron'))).toBe('20 triangles and 12 pentagons');
    expect(faceCensus(getSolid('cuboctahedron'))).toBe('8 triangles and 6 squares');
  });
});
