// What stands behind the solid: a dark sky with a low glow along the horizon, and a faint grid
// floor that fades with distance. Both are one draw each and cost almost nothing.
import { BackSide, Color, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry, type Camera, type Scene } from 'three';

export const BACKGROUND = 0x0a0612;

const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`;

const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uBase;
uniform vec3 uGlow;
uniform vec3 uLine;
varying vec3 vDir;
void main() {
  float h = normalize( vDir ).y;
  float wide = exp( -abs( h ) * 9.0 );
  float thin = exp( -abs( h ) * 70.0 );
  vec3 col = uBase + uGlow * wide * 0.5 + uLine * thin * 0.22;
  col += uBase * 0.6 * smoothstep( 0.0, 1.0, h );
  gl_FragColor = vec4( col, 1.0 );
  #include <colorspace_fragment>
}`;

const FLOOR_VERTEX = /* glsl */ `
varying vec2 vPlane;
void main() {
  vec4 world = modelMatrix * vec4( position, 1.0 );
  vPlane = world.xz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FLOOR_FRAGMENT = /* glsl */ `
uniform vec3 uMinor;
uniform vec3 uMajor;
uniform vec3 uPool;
uniform float uReach;
varying vec2 vPlane;
float grid( vec2 p, float thickness ) {
  vec2 w = fwidth( p );
  vec2 g = abs( fract( p - 0.5 ) - 0.5 ) / max( w, vec2( 1e-5 ) );
  float line = 1.0 - min( min( g.x, g.y ) / thickness, 1.0 );
  // where the lines are closer than a pixel or two the grid would shimmer: let it go
  float dense = max( w.x, w.y );
  return line * ( 1.0 - smoothstep( 0.25, 0.7, dense ) );
}
void main() {
  float d = length( vPlane );
  float minor = grid( vPlane, 1.0 );
  float major = grid( vPlane / 4.0, 1.4 );
  float fade = exp( -d / uReach );
  vec3 col = uMinor * minor * 0.55 + uMajor * major * 0.8;
  float alpha = max( minor * 0.55, major * 0.8 ) * fade;
  // a soft pool of light under the solid
  float pool = exp( -d * d / ( uReach * uReach * 0.08 ) ) * 0.10;
  gl_FragColor = vec4( col * fade + uPool * pool, max( alpha, pool ) );
  #include <colorspace_fragment>
}`;

export interface Scenery {
  /** Keep the sky round the camera and the grid's reach in step with the size of what is shown. */
  update(camera: Camera, reach: number): void;
  dispose(): void;
}

export function createScenery(scene: Scene): Scenery {
  const skyMaterial = new ShaderMaterial({
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
    uniforms: {
      uBase: { value: new Color(BACKGROUND) },
      uGlow: { value: new Color(0x4a1470) },
      uLine: { value: new Color(0xff3df0) },
    },
    side: BackSide,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  const skyGeometry = new SphereGeometry(400, 24, 16);
  const sky = new Mesh(skyGeometry, skyMaterial);
  sky.frustumCulled = false;
  sky.renderOrder = -3;
  scene.add(sky);

  const floorMaterial = new ShaderMaterial({
    vertexShader: FLOOR_VERTEX,
    fragmentShader: FLOOR_FRAGMENT,
    uniforms: {
      uMinor: { value: new Color(0x4a36a8) },
      uMajor: { value: new Color(0x3d9aff) },
      uPool: { value: new Color(0x7a2ad0) },
      uReach: { value: 14 },
    },
    transparent: true,
    depthWrite: false,
  });
  const floorGeometry = new PlaneGeometry(700, 700);
  floorGeometry.rotateX(-Math.PI / 2);
  const floor = new Mesh(floorGeometry, floorMaterial);
  floor.frustumCulled = false;
  floor.renderOrder = -2;
  scene.add(floor);

  return {
    update(camera, reach) {
      sky.position.copy(camera.position);
      sky.updateMatrixWorld();
      floorMaterial.uniforms['uReach']!.value = reach;
    },
    dispose() {
      scene.remove(sky, floor);
      skyGeometry.dispose();
      skyMaterial.dispose();
      floorGeometry.dispose();
      floorMaterial.dispose();
    },
  };
}
