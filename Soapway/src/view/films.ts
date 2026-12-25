// Films: one pool of instances drawn three times (light on the floor, the sheet, the bright top edge), and the gold net.
import {
  type Color, DynamicDrawUsage, type Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry,
} from 'three';
import { type Solution } from '../contracts';
import { material, type Shared } from './glsl';

const CAP = 72;
const GHOST_CAP = 48;

/** Position on a film: u along it, v up it; a moving film bows sideways. */
const FILM_VERTEX = /* glsl */ `
  attribute vec4 iEnds; // ax, az, bx, bz
  attribute vec4 iLook; // bow, seed, flash, sheet opacity
  attribute vec4 iTint; // colour, amount
  attribute vec3 iLine; // 1 dashed or 2 fraying, opacity, width
  varying vec4 vLook; varying vec4 vTint; varying vec3 vLine; varying vec2 vUv2; varying float vS; varying float vLen;
  vec2 along, side;
  void film() {
    vec2 d = iEnds.zw - iEnds.xy;
    vLen = max(length(d), 1e-4);
    along = d / vLen; side = vec2(-along.y, along.x);
    vLook = iLook; vTint = iTint; vLine = iLine;
  }
  vec3 at(float u, float v) {
    vec2 p = mix(iEnds.xy, iEnds.zw, u) + side * iLook.x * sin(PI * u) * (0.75 + 0.35 * sin(PI * v));
    return vec3(p.x, v * FILM_H, p.y);
  }
`;
const FILM_VARYINGS = /* glsl */ `
  varying vec4 vLook; varying vec4 vTint; varying vec3 vLine; varying vec2 vUv2; varying float vS; varying float vLen;
`;

export class Films {
  private readonly ends = new InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  private readonly look = new InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  private readonly tint = new InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  private readonly line = new InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
  private readonly geos: InstancedBufferGeometry[] = [];
  private n = 0;

  constructor(root: Group, shared: Shared) {
    for (const a of [this.ends, this.look, this.tint, this.line]) a.setUsage(DynamicDrawUsage);
    const glow = material(shared, {
      blend: true,
      vertex: FILM_VERTEX + /* glsl */ `
        varying vec2 vQ;
        void main() {
          film();
          float u = position.x + 0.5;
          vS = mix(-0.4, vLen + 0.4, u);
          vQ = vec2(vS, position.y * 1.1);
          vec2 p = iEnds.xy + along * vS + side * (vQ.y + iLook.x * sin(PI * clamp(vS / vLen, 0.0, 1.0)) * 0.75);
          vUv2 = vec2(u, 0.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(p.x, 0.012, p.y, 1.0);
        }`,
      fragment: FILM_VARYINGS + /* glsl */ `
        varying vec2 vQ;
        void main() {
          float d = length(vec2(vQ.x - clamp(vQ.x, 0.0, vLen), vQ.y));
          vec3 c = mix(vec3(1.0), soap(300.0 + 260.0 * abs(vQ.y) + 60.0 * flow(vec2(vS, vLook.y), uTime), 1.0), 0.6);
          c = mix(c, vTint.rgb, vTint.a);
          float soft = max(0.0, 1.0 - d / 0.5);
          float a = 0.42 * soft * soft;
          vec4 o = vec4(c, 1.0) * a;
          // where the film stands on the water: a dark line in a soft shadow. This is the line that thorns judge.
          float w = max(0.042, 1.5 / uPpu), px = 0.6 / uPpu;
          float shadow = 0.34 * (1.0 - smoothstep(w, w + 0.16, d));
          float foot = 0.80 * (1.0 - smoothstep(w - px, w + px, d));
          vec3 dark = mix(uInk, vTint.rgb * 0.75, 0.7 * step(1.5, vLine.x));
          o = mix(o, vec4(dark, 1.0), max(shadow, foot));
          gl_FragColor = o * min(1.0, vLook.w);
        }`,
    });
    const sheet = material(shared, {
      blend: true,
      vertex: FILM_VERTEX + /* glsl */ `
        varying vec3 vW; varying vec3 vN;
        void main() {
          film();
          vec2 uv2 = position.xy + 0.5;
          vUv2 = uv2; vS = uv2.x * vLen;
          vW = at(uv2.x, uv2.y);
          float slope = iLook.x * PI * cos(PI * uv2.x) / vLen;
          vN = vec3(side.x - along.x * slope, -iLook.x * 1.2 * cos(PI * uv2.y) * sin(PI * uv2.x), side.y - along.y * slope);
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      fragment: FILM_VARYINGS + /* glsl */ `
        varying vec3 vW; varying vec3 vN;
        void main() {
          float v = vUv2.y, t = uTime;
          vec2 p = vec2(vS + vLook.y * 7.0, v);
          float f = flow(vec2(p.x * 0.8, v * 1.5), t);
          float g = flow(vec2(p.x * 1.1 + 3.0, v * 1.2 + 5.0), t * 0.8);
          vec3 V = normalize(cameraPosition - vW);
          vec3 N = normalize(normalize(vN) + 0.10 * vec3(g, f, -g));
          float c = abs(dot(N, V));
          // the film drains: thin at the top, thick at the foot, so the bands lie flat and drift
          float nm = 150.0 + 330.0 * pow(1.0 - v, 1.2) + 58.0 * f + 260.0 * vLook.z;
          vec3 col = soap(nm, 0.35 + 0.65 * c);
          float lum = dot(col, vec3(0.3, 0.5, 0.2));
          col = mix(vec3(lum), col, 0.92) * 0.58 + 0.47;
          float fres = pow(1.0 - c, 3.0);
          col = mix(col, vec3(1.0), 0.35 * fres);
          // a slow window of light slides along the sheet
          float sheen = smoothstep(0.55, 1.0, sin(vS * 1.1 + v * 1.2 - t * 0.5 + vLook.y * 9.0));
          col += 0.18 * sheen;
          float ends = min(vS, vLen - vS);
          float rim = exp(-ends * 9.0) * 0.35 + 0.30 * smoothstep(0.72, 1.0, v) + 0.14 * smoothstep(0.12, 0.0, v);
          float a = 0.40 + 0.24 * lum + 0.30 * fres + rim + 0.12 * sheen + 0.5 * vLook.z;
          col = mix(col, vTint.rgb, vTint.a);
          // a film about to burst wears through in holes
          float worn = step(1.5, vLine.x);
          float hole = smoothstep(-0.25, 0.10, sin(vS * 9.0 + 2.0 * sin(v * 7.0 + t * 9.0)) + sin(v * 11.0 - vS * 4.0 + t * 7.0) + 0.55);
          a *= mix(1.0, 0.25 + 0.75 * hole, worn);
          a = clamp(a, 0.0, 0.92) * vLook.w;
          gl_FragColor = vec4(min(col, 1.0) * a, a);
        }`,
    });
    const edge = material(shared, {
      blend: true,
      vertex: FILM_VERTEX + /* glsl */ `
        varying float vPx; varying float vCore; varying float vRim;
        vec4 clip(float u) { return projectionMatrix * viewMatrix * vec4(at(u, 1.0), 1.0); }
        void main() {
          film();
          float u = position.x + 0.5;
          vUv2 = vec2(u, 1.0); vS = u * vLen;
          vec4 c = clip(u), a = clip(u - 0.02), b = clip(u + 0.02);
          vec2 d = (b.xy / b.w - a.xy / a.w) * uView;
          d = length(d) > 1e-4 ? normalize(d) : vec2(1.0, 0.0);
          vCore = max(1.8, 0.043 * uPpu) * iLine.z;  // half of the bright line, CSS px
          vRim = max(1.3, 0.026 * uPpu);
          vPx = position.y * 2.0 * (vCore + vRim + 1.0);
          c.xy += vec2(-d.y, d.x) * vPx * 2.0 / uView * c.w;
          gl_Position = c;
        }`,
      fragment: FILM_VARYINGS + /* glsl */ `
        varying float vPx; varying float vCore; varying float vRim;
        void main() {
          float d = abs(vPx), w = 0.6 / uDpr;
          float core = 1.0 - smoothstep(vCore - w, vCore + w, d);
          float all = 1.0 - smoothstep(vCore + vRim - w, vCore + vRim + w, d);
          vec3 c = mix(vec3(1.0), soap(330.0 + 80.0 * flow(vec2(vS * 0.7, vLook.y), uTime), 1.0), 0.16) + vLook.z * 0.3;
          c = mix(c, vTint.rgb, min(1.0, vTint.a * 1.25));
          float a = all * mix(0.62, 1.0, core) * vLine.y;
          float dash = smoothstep(0.42, 0.48, abs(fract(vS / 0.42 - uTime * 0.6) - 0.5) + 0.2);
          // fraying: torn at uneven gaps that jump about
          float tear = step(0.30, fract(sin(floor(vS / 0.17) * 12.99 + floor(uTime * 9.0) * 4.1) * 43758.5));
          float cut = smoothstep(0.40, 0.46, abs(fract(vS / 0.34) - 0.5));
          a *= vLine.x > 1.5 ? (1.0 - cut) * mix(0.45, 1.0, tear) : mix(1.0, 1.0 - dash, vLine.x);
          c = mix(uInk, min(c, 1.0), core);
          gl_FragColor = vec4(c * a, a);
        }`,
    });
    this.add(root, new PlaneGeometry(1, 1), glow, 2);
    this.add(root, new PlaneGeometry(1, 1, 18, 7), sheet, 20);
    this.add(root, new PlaneGeometry(1, 1, 24, 1), edge, 22);
  }

  private add(root: Group, base: PlaneGeometry, mat: ReturnType<typeof material>, order: number): void {
    const g = new InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', base.getAttribute('position'));
    g.setAttribute('iEnds', this.ends);
    g.setAttribute('iLook', this.look);
    g.setAttribute('iTint', this.tint);
    g.setAttribute('iLine', this.line);
    g.instanceCount = 0;
    mat.side = 2;
    const m = new Mesh(g, mat);
    m.frustumCulled = false;
    m.renderOrder = order;
    root.add(m);
    this.geos.push(g);
  }

  begin(): void {
    this.n = 0;
  }

  /** Adds one film for this frame. Points are board units. */
  push(
    ax: number, ay: number, bx: number, by: number, bow: number, seed: number, flash: number, opacity: number,
    tint: Color, amount: number, dashed: number, lineOpacity: number, width: number,
  ): void {
    const i = this.n;
    if (i >= CAP) return;
    this.n++;
    this.ends.setXYZW(i, ax, -ay, bx, -by);
    this.look.setXYZW(i, bow, seed, flash, opacity);
    this.tint.setXYZW(i, tint.r, tint.g, tint.b, amount);
    this.line.setXYZ(i, dashed, lineOpacity, width);
  }

  end(): void {
    for (const g of this.geos) g.instanceCount = this.n;
    this.ends.needsUpdate = this.look.needsUpdate = this.tint.needsUpdate = this.line.needsUpdate = true;
  }
}

/** The shortest net as a gold inlay in the floor. */
export class Ghost {
  private readonly ends = new InstancedBufferAttribute(new Float32Array(GHOST_CAP * 4), 4);
  private readonly geo = new InstancedBufferGeometry();
  private readonly amount = { value: 0 };
  private readonly meshes: Mesh[] = [];
  private shown: Solution | null = null;

  constructor(root: Group, shared: Shared) {
    const base = new PlaneGeometry(1, 1);
    this.geo.index = base.index;
    this.geo.setAttribute('position', base.getAttribute('position'));
    this.geo.setAttribute('iEnds', this.ends);
    this.geo.instanceCount = 0;
    // two passes, so that no outline crosses the gold where bars meet
    for (let pass = 0; pass < 2; pass++) {
      const m = new Mesh(this.geo, material(shared, {
        blend: true,
        uniforms: { uAmount: this.amount },
        vertex: /* glsl */ `
          attribute vec4 iEnds; uniform float uAmount;
          varying vec2 vQ; varying float vLen; varying vec2 vP;
          void main() {
            vec2 d = iEnds.zw - iEnds.xy; float len = max(length(d), 1e-4); d /= len;
            vLen = len * smoothstep(0.0, 1.0, uAmount);
            vQ = vec2(position.x * (vLen + 1.2), position.y * 1.2);
            vP = mix(iEnds.xy, iEnds.zw, 0.5) + d * vQ.x + vec2(-d.y, d.x) * vQ.y;
            gl_Position = projectionMatrix * viewMatrix * vec4(vP.x, 0.03, vP.y, 1.0);
          }`,
        fragment: /* glsl */ `
          uniform float uAmount; varying vec2 vQ; varying float vLen; varying vec2 vP;
          void main() {
            float d = length(vec2(max(abs(vQ.x) - vLen * 0.5, 0.0), vQ.y));
            float w = fwidth(d) * 0.8;
            ${pass === 0 ? /* glsl */ `
            float line = 1.0 - smoothstep(0.185 - w, 0.185 + w, d);
            float halo = pow(max(0.0, 1.0 - d / 0.6), 2.0) * (0.55 + 0.12 * sin(uTime * 2.2));
            vec4 c = vec4(vec3(1.0, 0.88, 0.45), 1.0) * halo;
            c = mix(c, vec4(0.60, 0.30, 0.02, 1.0), line);
            gl_FragColor = c * uAmount;` : /* glsl */ `
            float core = 1.0 - smoothstep(0.13 - w, 0.13 + w, d);
            vec3 gold = mix(vec3(1.0, 0.86, 0.32), vec3(0.98, 0.68, 0.10), smoothstep(-0.13, 0.13, vQ.y));
            float glint = smoothstep(0.93, 1.0, sin((vP.x + vP.y) * 1.1 - uTime * 1.8));
            gold = mix(gold, vec3(1.0, 0.98, 0.82), max(glint * 0.85, 0.7 * (1.0 - smoothstep(0.015, 0.04, abs(d - 0.05)))));
            gl_FragColor = vec4(gold, 1.0) * core * uAmount;`}
          }`,
      }));
      m.material.side = 2;
      m.frustumCulled = false;
      m.renderOrder = 4 + pass;
      m.visible = false;
      root.add(m);
      this.meshes.push(m);
    }
  }

  set(ghost: { net: Solution; amount: number } | null): void {
    const on = ghost !== null && ghost.amount > 0.001;
    for (const m of this.meshes) m.visible = on;
    if (!ghost || !on) return;
    this.amount.value = Math.min(1, ghost.amount);
    if (ghost.net === this.shown) return;
    this.shown = ghost.net;
    let n = 0;
    for (const e of ghost.net.edges) {
      const a = ghost.net.nodes[e[0]], b = ghost.net.nodes[e[1]];
      if (a && b && n < GHOST_CAP) this.ends.setXYZW(n++, a.x, -a.y, b.x, -b.y);
    }
    this.geo.instanceCount = n;
    this.ends.needsUpdate = true;
  }
}
