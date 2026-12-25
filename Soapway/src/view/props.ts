// Solid things on the tray: candy pins, pearl pins, thorns, the beads where films meet, and their soft shadows.
import {
  BufferAttribute, BufferGeometry, Color, ConeGeometry, DynamicDrawUsage, type Group, InstancedMesh, LatheGeometry,
  Matrix4, PlaneGeometry, SphereGeometry, Vector2, Vector3,
} from 'three';
import { type Board } from '../contracts';
import { FILM_H, material, setHex, type Shared, UP } from './glsl';
import { type Theme } from './themes';

const CAP = 32;
const BEADS = 48;

const SOLID_VERTEX = /* glsl */ `
  varying vec3 vN; varying vec3 vW; varying vec3 vO; varying vec3 vC;
  void main() {
    vO = position;
    vC = vec3(1.0);
    #ifdef USE_INSTANCING_COLOR
      vC = instanceColor;
    #endif
    vN = mat3(instanceMatrix) * normal;
    vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const SOLID = /* glsl */ `varying vec3 vN; varying vec3 vW; varying vec3 vO; varying vec3 vC;`;

function lathe(points: readonly (readonly [number, number])[], ballY: number, ballR: number, from: number): LatheGeometry {
  const v = points.map(([r, y]) => new Vector2(r, y));
  for (let i = 0; i <= 14; i++) {
    const a = from + (Math.PI / 2 - from) * i / 14;
    v.push(new Vector2(Math.max(0, ballR * Math.cos(a)), ballY + ballR * Math.sin(a)));
  }
  return new LatheGeometry(v, 28);
}

/** Joins geometries, storing a part number per vertex for the shader. */
function join(parts: { g: BufferGeometry; part: number }[]): BufferGeometry {
  const pos: number[] = [], nor: number[] = [], part: number[] = [], idx: number[] = [];
  for (const p of parts) {
    const base = pos.length / 3;
    pos.push(...p.g.getAttribute('position').array);
    nor.push(...p.g.getAttribute('normal').array);
    for (let i = 0; i < p.g.getAttribute('position').count; i++) part.push(p.part);
    for (const i of p.g.index!.array) idx.push(base + i);
    p.g.dispose();
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('part', new BufferAttribute(new Float32Array(part), 1));
  g.setIndex(idx);
  return g;
}

/** A round burr of radius about 0.62 standing on the floor, for a thorn of radius 1. */
function burrGeometry(): BufferGeometry {
  const parts: { g: BufferGeometry; part: number }[] = [];
  const R = 0.36, cy = 0.4;
  parts.push({ g: new SphereGeometry(R, 24, 18).scale(1, 0.95, 1).translate(0, cy, 0), part: 0 });
  const m = new Matrix4(), dir = new Vector3(), eye = new Vector3(0, 0.35, 0.94).normalize();
  const n = 34;
  for (let i = 0; i < n; i++) {
    const y = 1 - 2 * (i + 0.5) / n;
    const a = i * 2.39996;
    const s = Math.sqrt(1 - y * y);
    dir.set(s * Math.cos(a), y, s * Math.sin(a));
    if (y < -0.55 || dir.dot(eye) > 0.76) continue; // room for the face
    const spike = new ConeGeometry(0.062, 0.3, 7).translate(0, 0.13, 0);
    m.lookAt(dir, new Vector3(), UP);
    spike.rotateX(Math.PI / 2).applyMatrix4(m).translate(dir.x * R, cy + dir.y * R * 0.95, dir.z * R);
    parts.push({ g: spike, part: 1 });
  }
  for (const x of [-0.115, 0.115]) {
    dir.set(x, 0.17, 0.31).setLength(R * 0.985);
    parts.push({ g: new SphereGeometry(0.05, 10, 8).translate(dir.x, cy + dir.y, dir.z), part: 2 });
    dir.set(x * 1.9, 0.07, 0.3).setLength(R * 0.96);
    parts.push({ g: new SphereGeometry(0.055, 10, 8).scale(1, 0.7, 0.6).translate(dir.x, cy + dir.y, dir.z), part: 3 });
  }
  return join(parts);
}

/** Height of a dropped thing at time t after it lets go, with two small bounces; 0 when it lies still. */
function drop(t: number): number {
  if (t < 0) return 7;
  if (t < 0.34) return 7 * (1 - (t / 0.34) ** 2);
  if (t < 0.6) return 0.62 * 4 * ((t - 0.34) / 0.26) * (1 - (t - 0.34) / 0.26);
  if (t < 0.76) return 0.17 * 4 * ((t - 0.6) / 0.16) * (1 - (t - 0.6) / 0.16);
  return 0;
}
/** Squash after each landing: more than 0 is flatter. */
function squash(t: number): number {
  return t < 0.34 ? -0.12 : 0.34 * Math.exp(-(t - 0.34) * 9) * Math.cos((t - 0.34) * 24);
}

export class Props {
  private readonly pins: InstancedMesh;
  private readonly pearls: InstancedMesh;
  private readonly burrs: InstancedMesh;
  private readonly sand: InstancedMesh;
  private readonly shade: InstancedMesh;
  private readonly beads: InstancedMesh;
  private readonly sandC = { value: new Color() };
  private readonly burrC = { value: new Color() };
  private readonly m = new Matrix4();
  private readonly c = new Color();
  private board: Board | null = null;
  private theme: Theme | null = null;
  private age = 0;
  private landed = 0;
  /** turns the row of colours, so that boards differ; kept while pins are moved by hand */
  private shift = 0;
  /** eased bob of lonely pins, by pin id */
  private readonly bob = new Float32Array(CAP);
  /** a short hop of a pin that was just joined, seconds left */
  private readonly hop = new Float32Array(CAP);
  still = false;

  constructor(root: Group, shared: Shared) {
    const H = FILM_H;
    const pin = lathe(
      [[0, 0], [0.33, 0], [0.37, 0.03], [0.37, 0.09], [0.33, 0.14], [0.24, 0.19], [0.185, 0.27], [0.165, 0.4], [0.165, H - 0.27]],
      H + 0.02, 0.31, -1.0,
    );
    this.pins = this.make(root, pin, 3, CAP, material(shared, {
      vertex: SOLID_VERTEX,
      fragment: SOLID + /* glsl */ `
        void main() {
          vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
          float k = sin(atan(vO.z, vO.x) * 3.0 + vO.y * 17.0);
          float stripe = smoothstep(-0.12, 0.12, k) * step(0.2, vO.y) * step(vO.y, FILM_H - 0.24);
          vec3 base = mix(vC, mix(vC, vec3(1.0), 0.86), stripe);
          vec3 c = gloss(base, N, V, 1.0);
          // sugar glows a little where light passes through its edge
          c += vC * 0.22 * pow(1.0 - max(dot(N, V), 0.0), 2.0);
          c *= mix(0.72, 1.0, smoothstep(0.0, 0.35, vW.y));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    const pearl = lathe(
      [[0, 0], [0.27, 0], [0.31, 0.03], [0.3, 0.08], [0.17, 0.13], [0.085, 0.2], [0.085, 0.36], [0.19, 0.42], [0.31, 0.53], [0.33, 0.6], [0.29, 0.6]],
      0.8, 0.35, -0.6,
    );
    this.pearls = this.make(root, pearl, 3, CAP, material(shared, {
      vertex: SOLID_VERTEX,
      fragment: SOLID + /* glsl */ `
        void main() {
          vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
          float ball = step(0.601, vO.y);
          float f = 1.0 - max(dot(N, V), 0.0);
          vec3 nacre = mix(vec3(1.0, 0.975, 0.94), soap(230.0 + 190.0 * f + 30.0 * sin(uTime * 0.7 + vW.x), 1.0), 0.10 + 0.34 * f);
          vec3 c = gloss(mix(vec3(1.0, 0.79, 0.30), nacre, ball), N, V, 1.0);
          c += ball * 0.05;
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    this.burrs = this.make(root, burrGeometry(), 3, CAP, material(shared, {
      uniforms: { uBurr: this.burrC },
      vertex: 'attribute float part; varying float vPart;' + SOLID_VERTEX.replace('vO = position;', 'vO = position; vPart = part;'),
      fragment: SOLID + /* glsl */ `
        uniform vec3 uBurr; varying float vPart;
        void main() {
          vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
          float rib = 0.5 + 0.5 * sin(atan(vO.z, vO.x) * 11.0);
          vec3 base = uBurr * mix(1.02, 1.28, rib);
          float shine = 0.25;
          if (vPart > 2.5) { base = mix(uBurr, vec3(1.0, 0.45, 0.45), 0.7); shine = 0.0; }
          else if (vPart > 1.5) { base = vec3(0.13, 0.09, 0.12); shine = 1.0; }
          else if (vPart > 0.5) { base = vec3(1.0, 0.95, 0.82); }
          gl_FragColor = vec4(gloss(base, N, V, shine), 1.0);
        }`,
    }));
    const bead = lathe([[0.0, 0], [0.09, 0], [0.05, 0.05], [0.034, 0.12], [0.034, H - 0.1]], H, 0.125, -1.2);
    this.beads = this.make(root, bead, 24, BEADS, material(shared, {
      vertex: SOLID_VERTEX,
      fragment: SOLID + /* glsl */ `
        void main() {
          vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
          float f = 1.0 - max(dot(N, V), 0.0);
          vec3 c = mix(vec3(1.0), soap(260.0 + 240.0 * f, 1.0), 0.22);
          c = mix(c, uInk, 0.62 * smoothstep(0.62, 0.92, f));
          c += 0.4 * smoothstep(0.93, 0.97, dot(reflect(-V, N), SUN));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));

    const flat = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.sand = this.make(root, flat, 1, CAP, material(shared, {
      blend: true,
      uniforms: { uSand: this.sandC },
      vertex: /* glsl */ `
        varying vec2 vQ; varying vec2 vP;
        void main() {
          vQ = position.xz * 1.12;
          vec4 w = modelMatrix * instanceMatrix * vec4(vQ.x, 0.0, vQ.y, 1.0);
          vP = w.xz; w.y = 0.01;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragment: /* glsl */ `
        uniform vec3 uSand; varying vec2 vQ; varying vec2 vP;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        void main() {
          float r = length(vQ), w = fwidth(r);
          float disc = 1.0 - smoothstep(1.0 - w, 1.0, r);   // the drawn edge is the true edge
          // a low mound: lit from the sun's side, raked in rings
          vec2 n = vQ * smoothstep(0.55, 1.0, r);
          vec3 c = uSand * (1.0 - 0.22 * dot(n, vec2(0.8, 0.6)));
          c *= 1.0 - 0.07 * smoothstep(0.2, 1.0, sin(r * 21.0)) * smoothstep(0.35, 0.5, r);
          vec2 g = vP * 11.0; vec2 cell = floor(g); float h = hash(cell);
          vec2 at = fract(g) - 0.5 - 0.5 * (vec2(h, hash(cell + 7.0)) - 0.5);
          c *= 1.0 + (h - 0.62) * 0.34 * (1.0 - smoothstep(0.13, 0.25, length(at)));
          c = mix(c, uSand * vec3(0.74, 0.60, 0.46), smoothstep(0.90, 0.93, r));
          float wet = 0.30 * (1.0 - smoothstep(1.0, 1.12, r)) * (1.0 - disc);
          gl_FragColor = vec4(c, 1.0) * disc + vec4(uInk, 1.0) * wet;
        }`,
    }));
    this.shade = this.make(root, flat, 3, CAP * 2, material(shared, {
      blend: true,
      vertex: /* glsl */ `
        varying vec2 vQ;
        void main() {
          vQ = position.xz * 1.6 + vec2(0.6, 0.45);
          vec4 w = modelMatrix * instanceMatrix * vec4(vQ.x, 0.0, vQ.y, 1.0);
          w.y = 0.02;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragment: /* glsl */ `
        varying vec2 vQ;
        void main() {
          vec2 e = vec2(0.62, 0.46);
          float h = clamp(dot(vQ, e) / dot(e, e), 0.0, 1.0);
          float d = length(vQ - e * h);
          float a = 0.42 * (1.0 - smoothstep(0.10, 0.36 + 0.22 * h, d)) * (1.0 - 0.45 * h);
          a = max(a, 0.36 * (1.0 - smoothstep(0.30, 0.50, length(vQ))));
          gl_FragColor = vec4(uInk * a, a);
        }`,
    }));
  }

  private make(root: Group, g: BufferGeometry, order: number, cap: number, mat: ReturnType<typeof material>): InstancedMesh {
    const m = new InstancedMesh(g, mat, cap);
    m.instanceMatrix.setUsage(DynamicDrawUsage);
    m.frustumCulled = false;
    m.renderOrder = order;
    m.count = 0;
    root.add(m);
    return m;
  }

  setTheme(t: Theme): void {
    this.theme = t;
    setHex(this.sandC.value, t.sand);
    setHex(this.burrC.value, t.burr);
    this.paint();
  }

  /** falling: pins drop in; otherwise they stand where the board says from the next frame on. */
  setBoard(board: Board, falling: boolean): void {
    if (falling || !this.board) this.shift = board.spec.seed;
    this.board = board;
    this.age = falling ? 0 : 99;
    this.landed = falling ? 0 : -1;
    if (falling) {
      this.bob.fill(0);
      this.hop.fill(0);
    }
    this.paint();
  }

  private paint(): void {
    if (!this.board || !this.theme) return;
    const p = this.theme.pins;
    let n = 0;
    for (const pin of this.board.pins) {
      if (pin.kind !== 'pin' || n >= CAP) continue;
      this.pins.setColorAt(n, setHex(this.c, p[(pin.id + this.shift) % p.length]!));
      n++;
    }
    if (this.pins.instanceColor) this.pins.instanceColor.needsUpdate = true;
  }

  /** The pin at a board point hops for joy. */
  hopAt(x: number, y: number): void {
    if (!this.board || this.still) return;
    for (const p of this.board.pins) if (Math.hypot(p.x - x, p.y - y) < 0.3 && p.id < CAP) this.hop[p.id] = 0.42;
  }

  /** Returns the index in board.pins of a pin that lands in this step, or -1. */
  step(lonely: readonly number[], time: number, dt: number): number {
    const b = this.board;
    this.age += dt;
    let pins = 0, pearls = 0, shades = 0, land = -1;
    if (b) {
      for (let i = 0; i < b.pins.length && i < CAP; i++) {
        const p = b.pins[i]!;
        const t = this.still ? 9 : this.age - 0.15 - i * 0.075;
        let y = drop(t), s = t > 1.2 ? 0 : squash(t);
        if (t >= 0.34 && !this.still && (this.landed & (1 << i)) === 0) {
          this.landed |= 1 << i;
          land = i;
        }
        const want = lonely.includes(p.id) && !this.still ? 1 : 0;
        this.bob[i]! += (want - this.bob[i]!) * Math.min(1, dt * 6);
        if (this.bob[i]! > 0.01 && t > 0.8) {
          // a hop and a rest, one pin after another
          const ph = (time * 0.75 + i * 0.17) % 1;
          const u = ph < 0.42 ? ph / 0.42 : 0;
          y += this.bob[i]! * 0.26 * 4 * u * (1 - u);
          s += this.bob[i]! * (ph < 0.42 ? -0.07 * Math.sin(Math.PI * u) : 0.12 * Math.exp(-(ph - 0.42) * 22) * Math.cos((ph - 0.42) * 38));
        }
        if (this.hop[i]! > 0) {
          this.hop[i] = Math.max(0, this.hop[i]! - dt);
          s += 0.22 * Math.sin((0.42 - this.hop[i]!) * 26) * (this.hop[i]! / 0.42);
        }
        this.m.makeScale(1 + s * 0.6, 1 - s, 1 + s * 0.6).setPosition(p.x, y, -p.y);
        if (p.kind === 'pin') this.pins.setMatrixAt(pins++, this.m);
        else this.pearls.setMatrixAt(pearls++, this.m);
        const k = 1 / (1 + y * 0.5);
        this.m.makeScale(k, k, k).setPosition(p.x + y * 0.55, 0, -p.y + y * 0.4);
        if (y < 5) this.shade.setMatrixAt(shades++, this.m);
      }
      const n = Math.min(b.thorns.length, CAP);
      for (let i = 0; i < n; i++) {
        const t = b.thorns[i]!;
        const g = this.still ? 1 : Math.min(1, Math.max(0, (this.age - 0.1 - i * 0.06) / 0.35));
        const grow = g * (1 + 0.5 * Math.sin(g * Math.PI)) * t.r * 1.3;
        this.m.makeScale(t.r * g, 1, t.r * g).setPosition(t.x, 0, -t.y);
        this.sand.setMatrixAt(i, this.m);
        const sway = this.still ? 0 : 0.10 * Math.sin(time * 1.3 + i * 2);
        this.m.makeRotationY(sway).scale(this.v.set(grow, grow * (1 + 0.025 * Math.sin(time * 2.1 + i)), grow)).setPosition(t.x, 0, -t.y);
        this.burrs.setMatrixAt(i, this.m);
        this.m.makeScale(t.r * 0.8 * g, 1, t.r * 0.8 * g).setPosition(t.x, 0, -t.y);
        this.shade.setMatrixAt(shades++, this.m);
      }
      this.sand.count = this.burrs.count = n;
    } else this.sand.count = this.burrs.count = 0;
    this.pins.count = pins;
    this.pearls.count = pearls;
    this.shade.count = shades;
    for (const m of [this.pins, this.pearls, this.burrs, this.sand, this.shade]) m.instanceMatrix.needsUpdate = true;
    return land;
  }
  private readonly v = new Vector3();

  beginBeads(): void {
    this.beads.count = 0;
  }
  bead(x: number, y: number, size: number): void {
    if (this.beads.count >= BEADS) return;
    this.m.makeScale(size, 1, size).setPosition(x, 0, -y);
    this.beads.setMatrixAt(this.beads.count++, this.m);
  }
  endBeads(): void {
    this.beads.instanceMatrix.needsUpdate = true;
  }
}
