// Fat line segments with per-segment colours, and the neon line material: additive, optionally
// soft across its width, so a wide soft line under a thin bright one reads as glow.
import { AdditiveBlending, DynamicDrawUsage, type InterleavedBufferAttribute } from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';

/** A set of line segments whose positions and colours are plain arrays, six numbers a segment. */
export interface Segments {
  readonly geometry: LineSegmentsGeometry;
  /** x y z of the start, x y z of the end, for each segment. */
  readonly positions: Float32Array;
  /** r g b of the start, r g b of the end, for each segment. Black draws nothing (additive). */
  readonly colors: Float32Array;
  positionsChanged(): void;
  colorsChanged(): void;
}

export function createSegments(count: number): Segments {
  const geometry = new LineSegmentsGeometry();
  const positions = new Float32Array(count * 6);
  const colors = new Float32Array(count * 6);
  // a segment of no length cannot be drawn: start with something harmless
  for (let i = 0; i < count; i++) positions[i * 6 + 3] = 1;
  geometry.setPositions(positions);
  geometry.setColors(colors);
  const start = geometry.attributes['instanceStart'] as InterleavedBufferAttribute;
  const colorStart = geometry.attributes['instanceColorStart'] as InterleavedBufferAttribute;
  start.data.setUsage(DynamicDrawUsage);
  colorStart.data.setUsage(DynamicDrawUsage);
  return {
    geometry,
    positions,
    colors,
    positionsChanged: () => {
      start.data.needsUpdate = true;
    },
    colorsChanged: () => {
      colorStart.data.needsUpdate = true;
    },
  };
}

export interface NeonOptions {
  /** Width in CSS pixels. */
  readonly width: number;
  readonly opacity: number;
  /** 1: brightness falls off from the middle of the line to nothing at its rim. 0: a hard line. */
  readonly soft: number;
  /** How far the colour is pushed towards white, 0 to 1. Black stays black. */
  readonly whiten: number;
  readonly depthTest: boolean;
}

export function createNeonMaterial(options: NeonOptions): LineMaterial {
  const material = new LineMaterial({
    linewidth: options.width,
    vertexColors: true,
    transparent: true,
    opacity: options.opacity,
    blending: AdditiveBlending,
    depthWrite: false,
    depthTest: options.depthTest,
  });
  const soft = { value: options.soft };
  const whiten = { value: options.whiten };
  material.onBeforeCompile = (shader) => {
    shader.uniforms['uSoft'] = soft;
    shader.uniforms['uWhiten'] = whiten;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float uSoft;\nuniform float uWhiten;\nvoid main() {')
      .replace(
        'gl_FragColor = vec4( diffuseColor.rgb, alpha );',
        `float nd = abs( vUv.x );
        if ( abs( vUv.y ) > 1.0 ) {
          float nb = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
          nd = length( vec2( vUv.x, nb ) );
        }
        float nf = 1.0 - clamp( nd, 0.0, 1.0 );
        alpha *= mix( 1.0, nf * nf, uSoft );
        vec3 nc = diffuseColor.rgb;
        float nm = max( nc.r, max( nc.g, nc.b ) );
        nc += uWhiten * nm * ( vec3( 1.0 ) - nc );
        gl_FragColor = vec4( nc, alpha );`,
      );
  };
  return material;
}

export function createLines(segments: Segments, material: LineMaterial, renderOrder: number): LineSegments2 {
  const lines = new LineSegments2(segments.geometry, material);
  lines.frustumCulled = false;
  lines.renderOrder = renderOrder;
  return lines;
}
