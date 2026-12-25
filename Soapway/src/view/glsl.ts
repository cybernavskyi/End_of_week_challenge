// Shared GLSL. Everything is lit by one procedural light tent, so there are no lights, maps or shadow passes.
import { Color, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector2, Vector3 } from 'three';

/** Uniforms every material shares by reference: setting `.value` once reaches them all. */
export function makeShared() {
  return {
    uTime: { value: 0 },
    /** canvas size in CSS pixels */
    uView: { value: new Vector2(1, 1) },
    /** CSS pixels per board unit near the centre */
    uPpu: { value: 40 },
    uDpr: { value: 1 },
    uInk: { value: new Color() },
    uGroundA: { value: new Color() },
    uGroundB: { value: new Color() },
    /** colour of the sunlight */
    uSun: { value: new Color(1, 1, 1) },
    /** the water of the run: 0 morning, 1 afternoon, 2 evening */
    uWater: { value: 0 },
    /** size of the tray as it comes in, 0 to about 1 */
    uTray: { value: 0 },
  };
}
export type Shared = ReturnType<typeof makeShared>;

/** Display-space colour from hex, bypassing three's conversion to linear. */
export function setHex(out: Color, hex: string): Color {
  const n = parseInt(hex.slice(1), 16);
  return out.setRGB((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255);
}

const from = { h: 0, s: 0, l: 0 };
const goal = { h: 0, s: 0, l: 0 };
/**
 * Moves a colour towards the hue of another the short way round the wheel, then scales its saturation and lightness.
 * Mixing plain colours would pass through grey: a green evening turns teal this way, not ash.
 */
export function turn(c: Color, to: Color, amount: number, sat: number, light: number): Color {
  c.getHSL(from);
  to.getHSL(goal);
  let d = goal.h - from.h;
  d -= Math.round(d);
  return c.setHSL((from.h + d * amount + 1) % 1, Math.min(1, from.s * sat), Math.min(1, from.l * light));
}

/** Height of a film and of the pins that hold it. */
export const FILM_H = 1;
/** Height of the plane that pointer rays meet. */
export const PICK_H = 0.6 * FILM_H;

const HEAD = /* glsl */ `
precision highp float;
#define PI 3.14159265
#define FILM_H ${FILM_H.toFixed(3)}
uniform float uTime, uPpu, uDpr, uTray, uWater;
uniform vec2 uView;
uniform vec3 uInk, uGroundA, uGroundB, uSun;
const vec3 SUN = vec3(-0.4537, 0.8250, -0.3369);
`;

const LOOKS = /* glsl */ `
// Thin-film interference: thickness in nm, cosine of the view angle -> reflected colour.
vec3 soap(float nm, float c) {
  float ct = sqrt(1.0 - (1.0 - c * c) / 1.769);
  return 0.5 - 0.5 * cos(4.0 * PI * 1.33 * nm * ct / vec3(650.0, 540.0, 450.0));
}
float flow(vec2 p, float t) {
  return sin(p.x * 1.7 + t * 0.6 + 1.3 * sin(p.y * 2.3 - t * 0.4))
    + 0.5 * sin(p.x * 3.9 - t * 0.5 + p.y * 3.1 + 2.0 * sin(p.x * 1.3 + t * 0.3));
}
vec3 studio(vec3 r) {
  vec3 c = mix(uGroundB * 0.8, vec3(1.0), smoothstep(-0.2, 0.9, r.y));
  return c;
}
// Moulded plastic or boiled sugar: soft wrap light, a bright window and a fresnel rim.
vec3 gloss(vec3 base, vec3 N, vec3 V, float shine) {
  float d = dot(N, SUN) * 0.5 + 0.5;
  vec3 c = base * mix(vec3(0.62) + 0.12 * uGroundB, 1.06 * mix(vec3(1.0), uSun, 0.6), d * d);
  c += base * base * 0.16 * (1.0 - d);
  vec3 r = reflect(-V, N);
  float f = pow(1.0 - max(dot(N, V), 0.0), 4.0);
  c = mix(c, studio(r), 0.05 + 0.4 * f * shine);
  float s = dot(r, SUN);
  c += shine * uSun * (0.8 * smoothstep(0.93, 0.965, s) + 0.16 * smoothstep(0.55, 1.0, s));
  return c;
}
float roundBox(vec2 p, float h, float r) {
  vec2 q = abs(p) - h + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
`;

export interface Mat {
  uniforms?: Record<string, { value: unknown }>;
  vertex: string;
  fragment: string;
  /** output is premultiplied, blended over */
  blend?: boolean;
  depthTest?: boolean;
}

export function material(shared: Shared, m: Mat): ShaderMaterial {
  const mat = new ShaderMaterial({
    uniforms: { ...shared, ...m.uniforms },
    vertexShader: HEAD + m.vertex,
    fragmentShader: HEAD + LOOKS + m.fragment,
    transparent: m.blend === true,
    depthWrite: m.blend !== true,
    depthTest: m.depthTest !== false,
  });
  if (m.blend) {
    mat.blending = CustomBlending;
    mat.blendSrc = OneFactor;
    mat.blendDst = OneMinusSrcAlphaFactor;
  }
  return mat;
}

export const UP = new Vector3(0, 1, 0);
