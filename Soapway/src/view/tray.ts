// Ground, tray and the sheet of soapy water with its ripples.
import { BufferAttribute, BufferGeometry, Color, type Group, Mesh, PlaneGeometry, Vector4 } from 'three';
import { material, setHex, type Shared, turn } from './glsl';
import { type Theme } from './themes';

const MID = 5.76;
const HALF_W = 0.38;
export const TRAY_OUT = MID + HALF_W;
const CORNER = 1.35;
const RIPPLES = 6;

/** A rounded cross-section swept round a rounded square, with smooth normals. */
function rimGeometry(): BufferGeometry {
  const path: number[] = []; // x, z, nx, nz
  const arc = 14;
  for (let c = 0; c < 4; c++) {
    const cx = (c === 0 || c === 3 ? 1 : -1) * (MID - CORNER);
    const cz = (c < 2 ? 1 : -1) * (MID - CORNER);
    for (let i = 0; i <= arc; i++) {
      const a = (c + i / arc) * Math.PI / 2;
      path.push(cx + CORNER * Math.cos(a), cz + CORNER * Math.sin(a), Math.cos(a), Math.sin(a));
    }
  }
  const rows = path.length / 4;
  const cols = 25;
  const pw = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  for (let r = 0; r <= rows; r++) {
    const k = (r % rows) * 4;
    const nx = path[k + 2]!, nz = path[k + 3]!;
    for (let c = 0; c < cols; c++) {
      const a = Math.PI * (-0.16 + 1.32 * c / (cols - 1));
      const d = HALF_W * pw(Math.cos(a), 0.62), y = 0.06 + 0.5 * pw(Math.sin(a), 0.62);
      // the normal of a superellipse with exponent 2 / 0.62
      let ny = pw(Math.sin(a), 1.38) / 0.5, nd = pw(Math.cos(a), 1.38) / HALF_W;
      const l = Math.hypot(ny, nd);
      ny /= l;
      nd /= l;
      pos.push(path[k]! + nx * d, y, path[k + 1]! + nz * d);
      nor.push(nx * nd, ny, nz * nd);
      if (r < rows && c < cols - 1) {
        const p = r * cols + c;
        idx.push(p, p + 1, p + cols, p + 1, p + cols + 1, p + cols);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setIndex(idx);
  return g;
}

export class Tray {
  private readonly tray = { value: new Color() };
  private readonly waterA = { value: new Color() };
  private readonly waterB = { value: new Color() };
  /** x, z, age, strength */
  private readonly ripples = { value: Array.from({ length: RIPPLES }, () => new Vector4(0, 0, 99, 0)) };
  private nextRipple = 0;
  private theme: Theme | null = null;

  constructor(root: Group, board: Group, shared: Shared) {
    const flat = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

    const ground = new Mesh(flat, material(shared, {
      vertex: /* glsl */ `
        varying vec2 vP;
        void main() {
          vP = position.xz * 60.0;
          gl_Position = projectionMatrix * viewMatrix * vec4(vP.x, -0.42, vP.y, 1.0);
        }`,
      fragment: /* glsl */ `
        varying vec2 vP;
        void main() {
          vec2 s01 = gl_FragCoord.xy / (uView * uDpr);
          vec3 c = mix(uGroundB, uGroundA, smoothstep(-0.1, 1.0, s01.y + 0.18 * (0.5 - s01.x)));
          // evening: the sky glows from behind the tray
          float eve = clamp(uWater - 1.0, 0.0, 1.0), noon = 1.0 - abs(uWater - 1.0);
          vec2 g = (s01 - vec2(0.5, 1.08)) * vec2(1.0, 1.25);
          c = mix(c, mix(uSun, vec3(1.0, 0.95, 0.80), 0.45), (0.75 * eve + 0.35 * noon) * exp(-dot(g, g) * 3.2));
          // large pale dots, like a tablecloth
          vec2 q = mat2(0.7071, -0.7071, 0.7071, 0.7071) * vP / 2.6;
          float dot0 = length(fract(q) - 0.5);
          float w = fwidth(q.x) * 1.2;
          c = mix(c, uSun, 0.26 * (1.0 - smoothstep(0.2 - w, 0.2 + w, dot0)));
          // the tray's shadow, wide and soft
          float s = roundBox(vP - vec2(0.55, 0.75) * (1.0 + 0.3 * uWater), 6.0 * uTray, 1.5);
          float near = roundBox(vP - vec2(0.15, 0.2), 6.0 * uTray, 1.5);
          float sh = 0.30 * (1.0 - smoothstep(-0.9, 1.7, s)) + 0.25 * (1.0 - smoothstep(-0.3, 0.45, near));
          c = mix(c, uInk, sh * smoothstep(0.05, 0.6, uTray));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    ground.renderOrder = 6; // opaque: last, so that the tray hides most of it from the pixel shader
    root.add(ground);

    board.add(new Mesh(rimGeometry(), material(shared, {
      uniforms: { uTrayC: this.tray },
      vertex: /* glsl */ `
        varying vec3 vN; varying vec3 vW;
        void main() {
          vN = normal;
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragment: /* glsl */ `
        uniform vec3 uTrayC; varying vec3 vN; varying vec3 vW;
        void main() {
          vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
          vec3 c = gloss(uTrayC, N, V, 0.55);
          // a long window reflection along the crown of the rim
          vec3 r = reflect(-V, N);
          c += 0.34 * smoothstep(0.05, 0.0, abs(r.z + 0.30)) * smoothstep(0.2, 0.7, r.y);
          c *= mix(0.80, 1.0, smoothstep(-0.35, 0.25, vW.y));
          gl_FragColor = vec4(c, 1.0);
        }`,
    })));

    const water = new Mesh(flat, material(shared, {
      uniforms: { uWaterA: this.waterA, uWaterB: this.waterB, uRipple: this.ripples },
      vertex: /* glsl */ `
        varying vec2 vP; varying vec3 vV;
        void main() {
          vP = position.xz * 5.55;
          vec4 w = modelMatrix * vec4(vP.x, 0.0, vP.y, 1.0);
          vV = cameraPosition - w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragment: /* glsl */ `
        uniform vec3 uWaterA, uWaterB; uniform vec4 uRipple[${RIPPLES}];
        varying vec2 vP; varying vec3 vV;
        void main() {
          vec2 bend = vec2(0.0); float ring = 0.0;
          for (int n = 0; n < ${RIPPLES}; n++) {
            vec4 r = uRipple[n];
            if (r.z > 1.6) continue;
            vec2 d = vP - r.xy; float l = length(d) + 1e-4;
            float x = l - r.z * 2.4;
            float w = r.w * exp(-x * x * 9.0) * (1.0 - r.z / 1.6) * sin(x * 13.0);
            bend += d / l * w; ring += w;
          }
          float m = length(vP) / 6.6;
          vec3 c = mix(uWaterA, uWaterB, smoothstep(0.15, 1.0, m));
          // warped cells of light
          vec2 q = vP * 0.72 + bend * 0.35 + 0.25 * vec2(sin(vP.y * 0.9 + uTime * 0.3), cos(vP.x * 0.8 - uTime * 0.25));
          float t = uTime * 0.35;
          float a = sin(q.x * 1.9 + t + 1.7 * sin(q.y * 1.3 - t * 0.7));
          float b = sin(q.y * 2.1 - t * 0.9 + 1.7 * sin(q.x * 1.5 + t * 0.6));
          float e = sin((q.x + q.y) * 1.4 + t * 0.8 + 1.4 * sin((q.x - q.y) * 1.2 - t));
          float web = 1.0 - min(min(abs(a + b), abs(b + e)), abs(a + e));
          c = mix(c, uSun, 0.07 * smoothstep(0.35, 1.0, web) + (0.09 + 0.05 * e) * smoothstep(0.74, 1.0, web));
          // a faint oil-like sheen, stronger at a flat angle
          vec3 N = normalize(vec3(bend.x * 0.5 + 0.03 * a, 1.0, bend.y * 0.5 + 0.03 * b)), V = normalize(vV);
          c = mix(c, soap(330.0 + 90.0 * flow(q * 0.35, uTime * 0.4), dot(N, V)), 0.05);
          // low sun: a warm path of light lies on the far water and breaks up in the ripples
          float low = clamp(uWater, 0.0, 2.0) * 0.5;
          float path = exp(-pow((vP.x + 1.2) / 2.6, 2.0)) * smoothstep(3.5, -5.5, vP.y + 0.35 * a);
          c = mix(c, uSun, low * low * path * (0.34 + 0.32 * smoothstep(0.2, 1.0, b * a + 0.4)));
          c += 0.35 * max(ring, 0.0) - 0.12 * max(-ring, 0.0);
          // the rim's shadow falls from the lit corner; opposite it, light gathers
          float wall = -roundBox(vP - vec2(0.42, 0.34), 5.4, 1.0);
          c = mix(c, uInk, 0.27 * (1.0 - smoothstep(-0.15, 0.55, wall)));
          float edge = -roundBox(vP, 5.4, 1.0);
          c = mix(c, uInk, 0.18 * (1.0 - smoothstep(0.0, 0.3, edge)));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    water.renderOrder = 5;
    board.add(water);
    for (const m of [ground, water]) m.frustumCulled = false;
  }

  setTheme(t: Theme): void {
    setHex(this.tray.value, t.tray);
    this.theme = t;
  }

  /** Water richer in the afternoon, deep in the evening; `noon` and `eve` run from 0 to 1. */
  light(noon: number, eve: number, dusk: Color): void {
    if (!this.theme) return;
    const a = setHex(this.waterA.value, this.theme.waterA), b = setHex(this.waterB.value, this.theme.waterB);
    turn(a, dusk, 0.05 * noon + 0.24 * eve, 1 + 0.12 * noon + 0.05 * eve, 1 - 0.06 * noon - 0.12 * eve);
    turn(b, dusk, 0.08 * noon + 0.38 * eve, 1 + 0.12 * noon + 0.10 * eve, 1 - 0.07 * noon - 0.20 * eve);
  }

  ripple(x: number, y: number, strength: number): void {
    this.ripples.value[this.nextRipple]!.set(x, -y, 0, strength);
    this.nextRipple = (this.nextRipple + 1) % RIPPLES;
  }

  step(dt: number): void {
    for (const r of this.ripples.value) r.z += dt;
  }
}
