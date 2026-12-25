// Loose things: droplets, sparkles and tiny bubbles (one Points pool), floating soap bubbles, and the marks that guide the hand.
import {
  BufferAttribute, BufferGeometry, type Color, DynamicDrawUsage, type Group, InstancedBufferAttribute,
  InstancedBufferGeometry, Mesh, PlaneGeometry, Points,
} from 'three';
import { material, type Shared } from './glsl';

const PARTICLES = 700;
export const DROPLET = 0, STAR = 1, BUBBLE = 2;

export class Particles {
  private readonly pos = new BufferAttribute(new Float32Array(PARTICLES * 3), 3);
  private readonly tint = new BufferAttribute(new Float32Array(PARTICLES * 4), 4);
  private readonly kind = new BufferAttribute(new Float32Array(PARTICLES * 3), 3); // size, type, turn
  private readonly vel = new Float32Array(PARTICLES * 3);
  /** seconds lived (negative: waiting) and seconds to live */
  private readonly age = new Float32Array(PARTICLES);
  private readonly life = new Float32Array(PARTICLES);
  private readonly size = new Float32Array(PARTICLES);
  private readonly points: Points;
  private next = 0;
  private live = false;

  constructor(root: Group, shared: Shared) {
    const g = new BufferGeometry();
    for (const [name, a] of [['position', this.pos], ['aTint', this.tint], ['aKind', this.kind]] as const) {
      a.setUsage(DynamicDrawUsage);
      g.setAttribute(name, a);
    }
    this.points = new Points(g, material(shared, {
      blend: true,
      vertex: /* glsl */ `
        attribute vec4 aTint; attribute vec3 aKind;
        varying vec4 vTint; varying vec3 vKind; varying float vPx;
        void main() {
          vTint = aTint; vKind = aKind;
          vec4 mv = viewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          vPx = aKind.x * uPpu * uDpr * length(cameraPosition) / -mv.z;
          gl_PointSize = aTint.a > 0.0 ? max(vPx, 3.0) : 0.0;
          if (aTint.a <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragment: /* glsl */ `
        varying vec4 vTint; varying vec3 vKind; varying float vPx;
        void main() {
          vec2 p = (gl_PointCoord - 0.5) * 2.0; p.y = -p.y;
          float r = length(p), w = 3.0 / max(vPx, 3.0);
          vec4 c;
          if (vKind.y < 0.5) {           // droplet: a clear bead with a dark edge
            float a = 1.0 - smoothstep(1.0 - w, 1.0, r);
            vec3 k = mix(vTint.rgb, vec3(1.0), 0.55 * (1.0 - r) + 0.9 * (1.0 - smoothstep(0.2, 0.36, length(p - vec2(-0.3, 0.35)))));
            k = mix(k, uInk, 0.55 * smoothstep(0.62, 0.95, r));
            c = vec4(k, 1.0) * a;
          } else if (vKind.y < 1.5) {    // four-pointed star
            float cs = cos(vKind.z), sn = sin(vKind.z);
            vec2 q = abs(mat2(cs, -sn, sn, cs) * p);
            float s = pow(q.x, 0.68) + pow(q.y, 0.68);
            float body = 1.0 - smoothstep(0.93 - w * 0.7, 0.93, s);
            float inner = 1.0 - smoothstep(0.55, 0.80, s);
            vec3 k = mix(vTint.rgb * vec3(0.86, 0.66, 0.42), mix(vTint.rgb, vec3(1.0), 0.45 * inner), smoothstep(0.93, 0.84, s));
            c = vec4(k, 1.0) * body;
          } else {                       // tiny bubble
            float z = sqrt(max(0.0, 1.0 - r * r));
            float a = (1.0 - smoothstep(1.0 - w, 1.0, r)) * (0.16 + 0.8 * pow(1.0 - z, 1.4));
            vec3 k = mix(vec3(1.0), soap(300.0 + 160.0 * p.y + vKind.z * 40.0, z), 0.6);
            float hi = 1.0 - smoothstep(0.10, 0.2, length(p - vec2(-0.4, 0.42)));
            c = mix(vec4(k, 1.0) * a, vec4(1.0), hi);
          }
          gl_FragColor = c * vTint.a;
        }`,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 30;
    this.points.visible = false;
    root.add(this.points);
    this.life.fill(1);
    this.age.fill(2);
  }

  /** x, z are world; `wait` delays the birth. */
  add(type: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, wait: number, c: Color): void {
    const i = this.next;
    this.next = (i + 1) % PARTICLES;
    this.pos.setXYZ(i, x, y, z);
    this.vel[i * 3] = vx;
    this.vel[i * 3 + 1] = vy;
    this.vel[i * 3 + 2] = vz;
    this.age[i] = -wait;
    this.life[i] = life;
    this.size[i] = size;
    this.tint.setXYZW(i, c.r, c.g, c.b, 0);
    this.kind.setXYZ(i, size, type, Math.random() * 6.28);
    this.live = true;
  }

  step(dt: number): void {
    this.points.visible = this.live;
    if (!this.live) return;
    let any = false;
    const P = this.pos.array, V = this.vel, T = this.tint.array, K = this.kind.array;
    for (let i = 0; i < PARTICLES; i++) {
      const a = this.age[i]! + dt, l = this.life[i]!;
      this.age[i] = a;
      if (a >= l) {
        T[i * 4 + 3] = 0;
        continue;
      }
      any = true;
      if (a < 0) continue;
      const j = i * 3, type = K[j + 1]!, u = a / l;
      const g = type === DROPLET ? -9 : type === STAR ? -4.2 : 0.9, drag = type === DROPLET ? 0.4 : 1.7;
      V[j + 1]! += g * dt;
      const k = Math.exp(-drag * dt);
      for (let c = 0; c < 3; c++) {
        V[j + c]! *= k;
        P[j + c]! += V[j + c]! * dt;
      }
      if (P[j + 1]! < 0.06 && V[j + 1]! < 0 && type !== BUBBLE) {
        // over the tray things land in the water with a tiny skip
        P[j + 1] = 0.06;
        V[j + 1]! *= -0.3;
        V[j]! *= 0.5;
        V[j + 2]! *= 0.5;
      }
      const grow = Math.min(1, a / 0.07);
      T[i * 4 + 3] = type === BUBBLE ? Math.min(1, (1 - u) * 6) : Math.min(1, (1 - u) * 3);
      K[j] = this.size[i]! * grow * (type === STAR ? (1 - u * 0.5) * (0.75 + 0.25 * Math.sin(a * 17 + i)) : type === BUBBLE ? 0.7 + 0.5 * u : 1 - 0.4 * u);
      if (type === STAR) K[j + 2]! += dt * 1.5 * (i % 2 ? 1 : -1);
    }
    this.live = any;
    this.pos.needsUpdate = this.tint.needsUpdate = this.kind.needsUpdate = true;
  }
}

const BUBBLES = 34;

/** Soap bubbles drifting round the tray; over the whole scene when there is no board. */
export class Bubbles {
  private readonly at = new InstancedBufferAttribute(new Float32Array(BUBBLES * 4), 4); // x, y, z, radius
  private readonly seed = new Float32Array(BUBBLES * 4);
  private readonly mesh: Mesh;
  private open = -1;

  constructor(root: Group, shared: Shared) {
    const base = new PlaneGeometry(2, 2);
    const g = new InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', base.getAttribute('position'));
    this.at.setUsage(DynamicDrawUsage);
    g.setAttribute('iAt', this.at);
    g.instanceCount = BUBBLES;
    for (let i = 0; i < BUBBLES * 4; i++) this.seed[i] = (Math.sin(i * 127.1 + 3.7) * 43758.5453 % 1 + 1) % 1;
    this.mesh = new Mesh(g, material(shared, {
      blend: true,
      vertex: /* glsl */ `
        attribute vec4 iAt; varying vec2 vQ; varying float vSeed;
        void main() {
          vQ = position.xy; vSeed = iAt.x + iAt.z;
          vec4 mv = viewMatrix * vec4(iAt.xyz, 1.0);
          float wob = 0.025 * sin(uTime * 2.3 + iAt.x * 4.0);
          mv.xy += position.xy * iAt.w * vec2(1.0 + wob, 1.0 - wob);
          gl_Position = projectionMatrix * mv;
        }`,
      fragment: /* glsl */ `
        varying vec2 vQ; varying float vSeed;
        void main() {
          float r = length(vQ), w = fwidth(r);
          if (r > 1.0) discard;
          float z = sqrt(1.0 - r * r);
          vec3 N = vec3(vQ, z);
          float nm = 330.0 - 150.0 * vQ.y + 60.0 * flow(N.xy * 1.6 + vSeed, uTime * 0.8);
          vec3 c = soap(nm, z);
          c = mix(vec3(dot(c, vec3(0.33))), c, 1.2) * 0.75 + 0.30;
          float a = 0.10 + 0.72 * pow(1.0 - z, 1.6);
          c = mix(c, vec3(1.0), 0.25);
          // darker hairline, so a bubble also reads on a pale ground
          float line = smoothstep(0.90, 0.985, r);
          c = mix(c, uInk, 0.22 * line);
          vec4 o = vec4(c, 1.0) * a;
          // window light above, its flipped image below
          vec2 q = mat2(0.80, 0.60, -0.60, 0.80) * (vQ - vec2(-0.40, 0.48));
          float win = 1.0 - smoothstep(0.0, 0.05, max(abs(q.x) - 0.20 + q.y * q.y * 0.6, abs(q.y) - 0.09 + q.x * q.x * 0.9));
          float low = 1.0 - smoothstep(0.0, 0.16, length((vQ - vec2(0.42, -0.52)) * mat2(0.75, 0.66, -0.66, 0.75) * vec2(0.7, 1.5)) - 0.08);
          o = mix(o, vec4(1.0), 0.9 * win + 0.38 * low);
          o *= 1.0 - smoothstep(1.0 - w * 1.5, 1.0, r);
          gl_FragColor = o;
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 26;
    root.add(this.mesh);
  }

  /** halfW, halfD: half of the visible ground in board units; cz its middle. */
  step(time: number, dt: number, title: boolean, halfW: number, halfD: number, cz: number): void {
    if (this.open < 0) this.open = title ? 1 : 0;
    this.open += ((title ? 1 : 0) - this.open) * Math.min(1, dt * 2.5);
    for (let i = 0; i < BUBBLES; i++) {
      const k = i * 4, s0 = this.seed[k]!, s1 = this.seed[k + 1]!, s2 = this.seed[k + 2]!, s3 = this.seed[k + 3]!;
      const ph = (time * (0.016 + 0.018 * s0) + s1) % 1;
      const size = 0.16 + 0.85 * s2 * s2 * s2 + (i % 9 === 0 ? 0.25 : 0);
      let x = (s0 * 2 - 1) * halfW * 1.05 + 0.35 * Math.sin(time * 0.35 + i * 1.7);
      let z = cz + ((i + s3) / BUBBLES * 2 - 1) * halfD * 1.1 - ph * 1.6;
      let show = Math.min(1, ph * 9, (1 - ph) * 9);
      // bubbles stay off the tray while there is one: push them out sideways or to the back, or hide them
      const m = 6.5 + size;
      if (Math.abs(x) < m + 0.9 && z > -m - 1.2 && z < m) {
        const toSide = m + 0.9 + s2 * 1.2;
        if (toSide < halfW + 0.6) x += (Math.sign(x || 1) * toSide - x) * (1 - this.open);
        else if (i % 3 === 0) z += (-m - 1.3 - s2 * 1.8 - z) * (1 - this.open);
        else show *= this.open;
      }
      const y = 0.4 + ph * 1.5;
      this.at.setXYZW(i, x, y, z, size * show * (1 + 0.25 * this.open));
    }
    this.at.needsUpdate = true;
  }
}

const MARKS = 24;
export const RING = 0, TIP = 1, SPOT = 2, HALO = 3, HOLD = 4, BANG = 5;

/** Rings and glows that point things out: `floor` ones lie in the tray, the others face the eye at film height. */
export class Marks {
  private readonly at = new InstancedBufferAttribute(new Float32Array(MARKS * 4), 4); // x, z, size, kind
  private readonly tint = new InstancedBufferAttribute(new Float32Array(MARKS * 4), 4);
  private readonly geo = new InstancedBufferGeometry();
  private n = 0;

  constructor(root: Group, shared: Shared, floor: boolean) {
    const base = new PlaneGeometry(2, 2);
    this.geo.index = base.index;
    this.geo.setAttribute('position', base.getAttribute('position'));
    this.geo.setAttribute('iAt', this.at.setUsage(DynamicDrawUsage));
    this.geo.setAttribute('iTint', this.tint.setUsage(DynamicDrawUsage));
    this.geo.instanceCount = 0;
    const m = new Mesh(this.geo, material(shared, {
      blend: true,
      depthTest: floor,
      vertex: /* glsl */ `
        attribute vec4 iAt; attribute vec4 iTint; varying vec2 vQ; varying float vKind; varying vec4 vTint; varying float vR;
        void main() {
          vQ = position.xy; vKind = iAt.w; vTint = iTint; vR = iAt.z;
          ${floor ? `
          gl_Position = projectionMatrix * viewMatrix * vec4(iAt.x + position.x * iAt.z, 0.035, iAt.y - position.y * iAt.z, 1.0);` : `
          vec4 mv = viewMatrix * vec4(iAt.x, FILM_H, iAt.y, 1.0);
          mv.xy += position.xy * iAt.z;
          gl_Position = projectionMatrix * mv;`}
        }`,
      fragment: /* glsl */ `
        varying vec2 vQ; varying float vKind; varying vec4 vTint; varying float vR;
        void main() {
          float r = length(vQ), w = fwidth(r);
          vec4 c = vec4(0.0);
          if (vKind < 0.5) {              // hover: a white ring with a dark edge
            float px = vR * uPpu;         // radius in CSS px
            float d = abs(r - 0.80) * px;
            float core = 1.0 - smoothstep(1.5, 2.1, d), all = 1.0 - smoothstep(2.9, 3.5, d);
            c = vec4(mix(uInk, vTint.rgb, core), 1.0) * all * mix(0.55, 1.0, core);
            c += vec4(1.0) * 0.16 * (1.0 - smoothstep(0.7, 0.8, r)) * (1.0 - c.a);
          } else if (vKind < 1.5) {       // the pulled end: a drop of soap
            float a = 1.0 - smoothstep(1.0 - w * 1.5, 1.0, r);
            vec3 k = mix(vTint.rgb, vec3(1.0), 0.5 * (1.0 - r));
            k = mix(k, uInk, 0.6 * smoothstep(0.70, 0.86, r));
            k = mix(k, vec3(1.0), 1.0 - smoothstep(0.16, 0.26, length(vQ - vec2(-0.28, 0.32))));
            c = vec4(k, 1.0) * a;
          } else if (vKind < 2.5) {       // compass: a glowing star with rings going out
            float glow = min(1.0, pow(max(0.0, 1.0 - r), 1.6) * 1.25) * (0.85 + 0.15 * sin(uTime * 3.0));
            float t = fract(uTime * 0.45);
            float ring = (1.0 - smoothstep(0.02, 0.05, abs(r - t * 0.95))) * (1.0 - t) * 0.9;
            vec2 q = abs(vQ) / 0.5;
            float star = 1.0 - smoothstep(0.90, 0.97, pow(q.x, 0.55) + pow(q.y, 0.55));
            float lineA = 1.0 - smoothstep(1.05, 1.11, pow(q.x, 0.55) + pow(q.y, 0.55));
            c = vec4(vTint.rgb, 1.0) * max(glow, ring);
            c = mix(c, vec4(uInk, 1.0), 0.7 * lineA);
            c = mix(c, vec4(mix(vTint.rgb, vec3(1.0), 0.9 - 1.6 * r), 1.0), star);
          } else if (vKind > 4.5) {       // comic burst: this film is about to go
            float n = atan(vQ.y, vQ.x) * 9.0 / 6.28318;
            float tip = 1.0 - 2.0 * abs(fract(n) - 0.5);
            float edge = mix(0.60, 0.94, 1.0 - tip) , ww = w * 1.6;
            float body = 1.0 - smoothstep(edge - 0.10 - ww, edge - 0.10, r), rim = 1.0 - smoothstep(edge - ww, edge, r);
            vec3 k = mix(vec3(1.0, 0.97, 0.80), vTint.rgb, smoothstep(0.18, 0.42, r));
            c = vec4(mix(uInk, k, body), 1.0) * rim;
          } else if (vKind > 3.5) {       // target of the pulled film: a wide ring with four ticks turning round it
            float px = vR * uPpu, d = abs(r - 0.86) * px;
            float turn = atan(vQ.y, vQ.x) + uTime * 0.9;
            float gap = smoothstep(0.10, 0.16, abs(fract(turn / 1.5708) - 0.5));
            float core = (1.0 - smoothstep(2.0, 2.7, d)) * gap, all = (1.0 - smoothstep(3.6, 4.3, d)) * smoothstep(0.05, 0.10, abs(fract(turn / 1.5708) - 0.5));
            c = vec4(mix(uInk, vTint.rgb, core), 1.0) * all * mix(0.6, 1.0, core);
            float fill = (1.0 - smoothstep(0.82, 0.86, r)) * (0.12 + 0.26 * smoothstep(0.35, 0.86, r));
            c += vec4(vTint.rgb, 1.0) * fill * (1.0 - c.a);
          } else {                        // still halo round a pin that has no soap yet
            float d = 1.0 - smoothstep(0.05, 0.12, abs(r - 0.78));
            c = vec4(vTint.rgb, 1.0) * d * 0.9;
          }
          gl_FragColor = c * vTint.a;
        }`,
    }));
    m.frustumCulled = false;
    m.renderOrder = floor ? 6 : 28;
    root.add(m);
  }

  begin(): void {
    this.n = 0;
  }
  push(kind: number, x: number, y: number, size: number, c: Color, alpha: number): void {
    if (this.n >= MARKS) return;
    this.at.setXYZW(this.n, x, -y, size, kind);
    this.tint.setXYZW(this.n++, c.r, c.g, c.b, alpha);
  }
  end(): void {
    this.geo.instanceCount = this.n;
    this.at.needsUpdate = this.tint.needsUpdate = true;
  }
}
