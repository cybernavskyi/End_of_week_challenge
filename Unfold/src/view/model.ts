// The solid as drawn: dark glass faces and glowing edges, with positions rewritten from the
// fold transforms. Every edge has two line segments, one for each face it belongs to: they lie on
// top of each other while the edge is joined (the second is then drawn black, which is nothing in
// additive blending) and come apart when a cut edge opens.
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  LessEqualDepth,
  Mesh,
  ShaderMaterial,
} from 'three';
import { type LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { type LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { type Cuts, type Mat4, type Solid } from '../contracts';
import { createLines, createNeonMaterial, createSegments, type Segments } from './lines';

export const JOINED = new Color(0x3df5ff);
export const CUT = new Color(0xff3df0);
/**
 * A joined edge that may not be cut now: a dull violet, so that it is mistaken neither for an
 * edge that can be cut (cyan, and faint cyan when seen through the glass) nor for a cut one.
 */
export const BLOCKED = new Color(0x4b3f96);

const FACE_VERTEX = /* glsl */ `
attribute float aInner;
attribute vec3 aGlow;
attribute float aTint;
varying float vInner;
varying vec3 vGlow;
varying float vTint;
varying vec3 vView;
void main() {
  vec4 mv = modelViewMatrix * vec4( position, 1.0 );
  vView = mv.xyz;
  vInner = aInner;
  vGlow = aGlow;
  vTint = aTint;
  gl_Position = projectionMatrix * mv;
}`;

const FACE_FRAGMENT = /* glsl */ `
uniform vec3 uOutside;
uniform vec3 uInside;
uniform vec3 uRim;
uniform vec3 uRed;
uniform float uOpacity;
uniform float uTintAmount;
varying float vInner;
varying vec3 vGlow;
varying float vTint;
varying vec3 vView;
void main() {
  vec3 n = normalize( cross( dFdx( vView ), dFdy( vView ) ) );
  float facing = abs( dot( n, normalize( vView ) ) );
  vec3 col = gl_FrontFacing ? uOutside : uInside;
  // glass: brighter where it is seen at a slant
  col += uRim * pow( 1.0 - facing, 2.5 );
  float tint = vTint * uTintAmount;
  col = mix( col, uRed, tint * 0.6 );
  // the edge's light falling a little way onto the face
  float glow = exp( -vInner * 18.0 );
  col += vGlow * glow * 0.22 * ( 1.0 - tint * 0.5 );
  gl_FragColor = vec4( col, min( 1.0, uOpacity + glow * 0.12 + tint * 0.08 ) );
  #include <colorspace_fragment>
}`;

export type OverlayKind = 'hover' | 'mark' | 'flash';

export interface Model {
  readonly group: Group;
  /** Two segments an edge: `2 * e` on face `f0`, `2 * e + 1` on face `f1`. Model coordinates. */
  readonly edges: Segments;
  setSolid(solid: Solid): void;
  /** Rewrite every position from the faces' transforms; null is the closed solid. */
  writePositions(transforms: readonly Mat4[] | null): void;
  /**
   * Colour the edges. `hinges` are the edges that hold the drawn net together (null: the solid is
   * shut); every other edge has come apart, and `split` (0 to 1) is how much of its second line
   * is shown.
   */
  writeColors(cuts: Cuts, split: number, hinges: ReadonlySet<number> | null): void;
  /** The joined edges to draw dimmer, from the next writeColors on. */
  setBlocked(blocked: ReadonlySet<number>): void;
  writeTints(overlapping: ReadonlySet<number>): void;
  setTintAmount(amount: number): void;
  /** Light one edge up (null: none). `strength` scales the brightness. */
  setOverlay(kind: OverlayKind, edgeId: number | null, strength: number): void;
  /** True when the second line of this edge is being drawn. */
  isSplit(edgeId: number): boolean;
  dispose(): void;
}

interface Overlay {
  readonly segments: Segments;
  readonly lines: readonly LineSegments2[];
  readonly materials: readonly LineMaterial[];
  edge: number | null;
  strength: number;
}

export function createModel(): Model {
  const group = new Group();
  group.matrixAutoUpdate = true;

  // ---- faces ----
  const faceMaterial = new ShaderMaterial({
    vertexShader: FACE_VERTEX,
    fragmentShader: FACE_FRAGMENT,
    uniforms: {
      uOutside: { value: new Color(0x0d0a22) },
      uInside: { value: new Color(0x1c1440) },
      uRim: { value: new Color(0x2a1f66) },
      uRed: { value: new Color(0xff2a4a) },
      uOpacity: { value: 0.8 },
      uTintAmount: { value: 0 },
    },
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    depthFunc: LessEqualDepth,
    polygonOffset: true,
    polygonOffsetFactor: 1.5,
    polygonOffsetUnits: 2,
  });
  // Depth first, colour second: only the nearest glass is drawn, whatever order the faces are
  // in, so a half-open solid (which is not convex) is right from every side.
  const depthMaterial = faceMaterial.clone();
  depthMaterial.uniforms = faceMaterial.uniforms;
  depthMaterial.colorWrite = false;
  depthMaterial.depthWrite = true;

  let faceGeometry = new BufferGeometry();
  const depthMesh = new Mesh(faceGeometry, depthMaterial);
  const faceMesh = new Mesh(faceGeometry, faceMaterial);
  depthMesh.frustumCulled = false;
  faceMesh.frustumCulled = false;
  depthMesh.renderOrder = 1;
  faceMesh.renderOrder = 2;
  group.add(depthMesh, faceMesh);

  // ---- edges ----
  const ghostMaterial = createNeonMaterial({ width: 1.5, opacity: 0.13, soft: 0, whiten: 0, depthTest: false });
  const glowMaterial = createNeonMaterial({ width: 15, opacity: 0.6, soft: 1, whiten: 0, depthTest: true });
  const coreMaterial = createNeonMaterial({ width: 2.2, opacity: 1, soft: 0, whiten: 0.45, depthTest: true });
  const edgeMaterials = [ghostMaterial, glowMaterial, coreMaterial];
  let edges = createSegments(1);
  let edgeLines: LineSegments2[] = [];

  const makeOverlay = (wide: number, thin: number, order: number): Overlay => {
    const segments = createSegments(2);
    const materials = [
      createNeonMaterial({ width: wide, opacity: 1, soft: 1, whiten: 0.3, depthTest: false }),
      createNeonMaterial({ width: thin, opacity: 1, soft: 0, whiten: 0.8, depthTest: false }),
    ];
    const lines = materials.map((m, i) => createLines(segments, m, order + i));
    for (const l of lines) {
      l.visible = false;
      group.add(l);
    }
    return { segments, lines, materials, edge: null, strength: 0 };
  };
  const overlays: Record<OverlayKind, Overlay> = {
    hover: makeOverlay(30, 4.5, 6),
    mark: makeOverlay(30, 4.5, 6),
    flash: makeOverlay(52, 8, 8),
  };

  let solid: Solid | null = null;
  let facePositions = new Float32Array(0);
  let faceGlow = new Float32Array(0);
  let faceTint = new Float32Array(0);
  /** Where each face's vertices start in the face buffers, in vertices. */
  let faceStart: number[] = [];
  let corners = new Float32Array(0);
  let cuts: Cuts = new Set<number>();
  let blocked: ReadonlySet<number> = new Set<number>();
  let split = 0;
  let hinges: ReadonlySet<number> | null = null;
  const apart = (e: number): number => (hinges !== null && !hinges.has(e) ? split : 0);

  const attribute = (name: string): BufferAttribute => faceGeometry.attributes[name] as BufferAttribute;

  const syncOverlay = (kind: OverlayKind): void => {
    const overlay = overlays[kind];
    const e = overlay.edge;
    const on = e !== null && solid !== null && e >= 0 && e < solid.edges.length && overlay.strength > 0;
    for (const l of overlay.lines) l.visible = on;
    if (!on || e === null) return;
    const { positions, colors } = overlay.segments;
    positions.set(edges.positions.subarray(e * 12, e * 12 + 12));
    const isCut = cuts.has(e);
    const base = kind === 'flash' ? null : isCut ? CUT : JOINED;
    const s = overlay.strength;
    const second = apart(e);
    for (let i = 0; i < 4; i++) {
      const k = i < 2 ? s : s * second;
      colors[i * 3] = (base ? base.r : 1) * k;
      colors[i * 3 + 1] = (base ? base.g : 1) * k;
      colors[i * 3 + 2] = (base ? base.b : 1) * k;
    }
    overlay.segments.positionsChanged();
    overlay.segments.colorsChanged();
  };

  return {
    group,
    get edges() {
      return edges;
    },

    setSolid(next) {
      solid = next;
      // faces: a fan of triangles round each face's centre
      let vertexCount = 0;
      let maxCorners = 0;
      faceStart = [];
      for (const face of next.faces) {
        faceStart.push(vertexCount);
        vertexCount += face.length * 3;
        maxCorners = Math.max(maxCorners, face.length);
      }
      corners = new Float32Array(maxCorners * 3);
      facePositions = new Float32Array(vertexCount * 3);
      faceGlow = new Float32Array(vertexCount * 3);
      faceTint = new Float32Array(vertexCount);
      const inner = new Float32Array(vertexCount);
      next.faces.forEach((face, f) => {
        // distance from the centre of a regular polygon with side 1 to its sides
        const apothem = 0.5 / Math.tan(Math.PI / face.length);
        for (let i = 0; i < face.length; i++) inner[faceStart[f]! + i * 3] = apothem;
      });
      faceGeometry.dispose();
      faceGeometry = new BufferGeometry();
      const position = new BufferAttribute(facePositions, 3);
      position.setUsage(DynamicDrawUsage);
      faceGeometry.setAttribute('position', position);
      faceGeometry.setAttribute('aInner', new BufferAttribute(inner, 1));
      faceGeometry.setAttribute('aGlow', new BufferAttribute(faceGlow, 3));
      faceGeometry.setAttribute('aTint', new BufferAttribute(faceTint, 1));
      depthMesh.geometry = faceGeometry;
      faceMesh.geometry = faceGeometry;

      // edges
      for (const l of edgeLines) group.remove(l);
      edges.geometry.dispose();
      edges = createSegments(next.edges.length * 2);
      edgeLines = edgeMaterials.map((m, i) => createLines(edges, m, 3 + i));
      for (const l of edgeLines) group.add(l);

      cuts = new Set<number>();
      blocked = new Set<number>();
      split = 0;
      hinges = null;
      overlays.hover.edge = null;
      overlays.mark.edge = null;
      overlays.flash.edge = null;
      this.writePositions(null);
      this.writeColors(cuts, 0, null);
    },

    writePositions(transforms) {
      if (!solid) return;
      const out = facePositions;
      const seg = edges.positions;
      const faces = solid.faces;
      for (let f = 0; f < faces.length; f++) {
        const face = faces[f]!;
        const n = face.length;
        const m = transforms ? transforms[f]! : null;
        let cx = 0;
        let cy = 0;
        let cz = 0;
        for (let i = 0; i < n; i++) {
          const v = solid.vertices[face[i]!]!;
          let x = v[0];
          let y = v[1];
          let z = v[2];
          if (m) {
            const tx = m[0]! * x + m[4]! * y + m[8]! * z + m[12]!;
            const ty = m[1]! * x + m[5]! * y + m[9]! * z + m[13]!;
            const tz = m[2]! * x + m[6]! * y + m[10]! * z + m[14]!;
            x = tx;
            y = ty;
            z = tz;
          }
          corners[i * 3] = x;
          corners[i * 3 + 1] = y;
          corners[i * 3 + 2] = z;
          cx += x;
          cy += y;
          cz += z;
        }
        cx /= n;
        cy /= n;
        cz /= n;
        let o = faceStart[f]! * 3;
        const faceEdges = solid.faceEdges[f]!;
        for (let i = 0; i < n; i++) {
          const a = i * 3;
          const b = ((i + 1) % n) * 3;
          out[o] = cx;
          out[o + 1] = cy;
          out[o + 2] = cz;
          out[o + 3] = corners[a]!;
          out[o + 4] = corners[a + 1]!;
          out[o + 5] = corners[a + 2]!;
          out[o + 6] = corners[b]!;
          out[o + 7] = corners[b + 1]!;
          out[o + 8] = corners[b + 2]!;
          o += 9;
          const e = faceEdges[i]!;
          const s = (e * 2 + (solid.edges[e]!.f0 === f ? 0 : 1)) * 6;
          seg[s] = corners[a]!;
          seg[s + 1] = corners[a + 1]!;
          seg[s + 2] = corners[a + 2]!;
          seg[s + 3] = corners[b]!;
          seg[s + 4] = corners[b + 1]!;
          seg[s + 5] = corners[b + 2]!;
        }
      }
      attribute('position').needsUpdate = true;
      edges.positionsChanged();
      syncOverlay('hover');
      syncOverlay('mark');
      syncOverlay('flash');
    },

    writeColors(nextCuts, nextSplit, nextHinges) {
      if (!solid) return;
      cuts = nextCuts;
      split = nextSplit;
      hinges = nextHinges;
      const col = edges.colors;
      for (const edge of solid.edges) {
        const isCut = cuts.has(edge.id);
        const c = isCut ? CUT : blocked.has(edge.id) ? BLOCKED : JOINED;
        const second = apart(edge.id);
        const dim = 1;
        const o = edge.id * 12;
        for (let i = 0; i < 4; i++) {
          const k = (i < 2 ? 1 : second) * dim;
          col[o + i * 3] = c.r * k;
          col[o + i * 3 + 1] = c.g * k;
          col[o + i * 3 + 2] = c.b * k;
        }
      }
      edges.colorsChanged();
      // the glass near an edge takes the edge's colour
      const glow = faceGlow;
      solid.faces.forEach((face, f) => {
        const faceEdges = solid!.faceEdges[f]!;
        let o = faceStart[f]! * 3;
        for (let i = 0; i < face.length; i++) {
          const isCut = cuts.has(faceEdges[i]!);
          const c = isCut ? CUT : blocked.has(faceEdges[i]!) ? BLOCKED : JOINED;
          const dim = 1;
          for (let k = 0; k < 3; k++) {
            glow[o] = c.r * dim;
            glow[o + 1] = c.g * dim;
            glow[o + 2] = c.b * dim;
            o += 3;
          }
        }
      });
      attribute('aGlow').needsUpdate = true;
      syncOverlay('hover');
      syncOverlay('mark');
      syncOverlay('flash');
    },

    setBlocked(next) {
      blocked = next;
    },

    writeTints(overlapping) {
      if (!solid) return;
      solid.faces.forEach((face, f) => {
        const t = overlapping.has(f) ? 1 : 0;
        const o = faceStart[f]!;
        faceTint.fill(t, o, o + face.length * 3);
      });
      attribute('aTint').needsUpdate = true;
    },

    setTintAmount(amount) {
      faceMaterial.uniforms['uTintAmount']!.value = amount;
    },

    setOverlay(kind, edgeId, strength) {
      const overlay = overlays[kind];
      overlay.edge = edgeId;
      overlay.strength = strength;
      syncOverlay(kind);
    },

    isSplit(edgeId) {
      return apart(edgeId) > 0;
    },

    dispose() {
      faceGeometry.dispose();
      faceMaterial.dispose();
      depthMaterial.dispose();
      edges.geometry.dispose();
      for (const m of edgeMaterials) m.dispose();
      for (const overlay of Object.values(overlays)) {
        overlay.segments.geometry.dispose();
        for (const m of overlay.materials) m.dispose();
      }
    },
  };
}
