// The 3D view (architecture 4 and 6): the solid over a neon grid, orbit by drag, tap an edge to
// cut it, and the unfolding animation. Everything the address could rebuild comes in through
// setState; the view keeps only the camera, the idle turn and where the animation has got to.
import { Euler, Matrix4, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer } from 'three';
import { type Cuts, type FaceTree, type Solid, type Vec2, type View, type ViewState } from '../contracts';
import { foldTransforms } from '../core';
import { createModel } from './model';
import { BACKGROUND, createScenery } from './scenery';

const FOV = 40;
/** Angles from straight up, in radians. */
const CLOSED_POLAR = 1.3;
const OPEN_POLAR = 0.62;
const MIN_POLAR = 0.08;
const MAX_POLAR = 1.5;
const MIN_ZOOM = 0.45;
const MAX_ZOOM = 2.4;
/** The net rests this far above the grid, so the two never fight for the same depth. */
const FLOOR_GAP = 0.015;
const IDLE_AFTER_MS = 3000;
const IDLE_SPEED = 0.22;
const TAP_MOVE_PX = 8;
/** A press this long on one spot is still a tap; the 8 pixels above are what tell a drag. */
const TAP_MS = 1000;
const REACH_TOUCH_PX = 22;
const REACH_MOUSE_PX = 12;
const FLASH_MS = 420;
/** The top of the canvas is under the wordmark and the round buttons: the flat net keeps clear of it. */
const TOP_CLEAR_PX = 60;
const NO_EDGES: ReadonlySet<number> = new Set<number>();
/** Fold per second: opening or following the slider, closing a net that was undone, changing nets. */
const SPEED = 0.72;
const SPEED_CLOSE = 1.1;
const SPEED_SWAP = 2.6;

const TILT = new Quaternion().setFromEuler(new Euler(0.42, 0, 0.3));
const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);

const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));
const smooth = (x: number): number => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const treeKey = (tree: FaceTree | null): string => (tree ? `${tree.root}:${tree.parent.join(',')}` : '');

interface Pointer {
  x: number;
  y: number;
}

/** The middle of one drawn line of an edge on the canvas. An edge that has come apart has two. */
interface Spot {
  readonly edge: number;
  readonly copy: number;
  readonly x: number;
  readonly y: number;
  /** Shut, neither of its faces looks at the camera: it is seen through the glass. */
  readonly behind: boolean;
}

const STEP = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] } as const;

interface Tap {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly time: number;
  readonly touch: boolean;
  moved: boolean;
}

export function createView(canvas: HTMLCanvasElement): View {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!gl) throw new Error('WebGL is not available');
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, context: gl, antialias: true, alpha: false });
  } catch {
    throw new Error('WebGL is not available');
  }
  renderer.setClearColor(BACKGROUND, 1);
  canvas.style.touchAction = 'none';

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 2000);
  const scenery = createScenery(scene);
  const model = createModel();
  scene.add(model.group);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // ---- what is being shown ----
  let solid: Solid | null = null;
  let cuts: Cuts = new Set<number>();
  let targetFold = 0;
  /** The tree the state asks for, and the one being drawn (which lags while the old one closes). */
  let wantTree: FaceTree | null = null;
  let wantKey = '';
  let shownTree: FaceTree | null = null;
  let shownKey = '';
  let shownHinges: Set<number> | null = null;
  let fold = 0;
  let split = 0;

  // ---- placement ----
  let radius = 1;
  let floatHeight = 2;
  let spin = 0.5;
  let spinSpeed = 0;
  const qClosed = new Quaternion();
  const qOpen = new Quaternion();
  const posClosed = new Vector3();
  const posOpen = new Vector3();
  /** Every corner of the flat net on the floor, x and z about the middle of the net. */
  let netPoints = new Float32Array(0);
  let netRadius = 1;

  // ---- camera ----
  const cam = { az: 0.55, azOpen: 0, polarClosed: CLOSED_POLAR, polarOpen: OPEN_POLAR, zoomClosed: 1, zoomOpen: 1 };
  let distClosed = 6;
  let distOpen = 12;
  let width = 1;
  let height = 1;
  /** How far down the picture is shifted now, in pixels, and the canvas size that was set for. */
  let shiftNow = 0;
  let shiftWidth = 0;
  let shiftHeight = 0;
  /** The strip at the top that the flat net stays out of; none on a canvas too low to spare it. */
  const topClear = (): number => (height >= TOP_CLEAR_PX * 4 ? TOP_CLEAR_PX : 0);

  // ---- input and feedback ----
  const pointers = new Map<number, Pointer>();
  let tap: Tap | null = null;
  let pinch = 0;
  let mouse: Pointer | null = null;
  let hoverEdge: number | null = null;
  /** The edge lit by markEdge (the keyboard's mark, the hint's pulse), and which of its two lines the mark last moved to. */
  let markedEdge: number | null = null;
  let markedCopy = 0;
  let nextCopy = { edge: -1, copy: 0 };
  let flashEdgeId: number | null = null;
  let flashStart = 0;
  let lastInput = -Infinity;
  let onTap: ((edgeId: number) => void) | null = null;

  let frames = 0;
  let dirty = true;
  let disposed = false;
  let raf = 0;
  let lastTime = -1;

  const v1 = new Vector3();
  const v2 = new Vector3();
  const v3 = new Vector3();
  const q1 = new Quaternion();
  const mvp = new Matrix4();

  // ---- fitting the camera ----

  const fitClosed = (): void => {
    const tanV = Math.tan((FOV * Math.PI) / 360);
    const half = Math.atan(Math.min(tanV, tanV * camera.aspect));
    distClosed = radius / Math.sin(half) / 0.6;
  };

  /** The distance at which every corner of the flat net is inside the frame, with a margin. */
  const fitOpen = (): void => {
    const a = cam.az + cam.azOpen;
    const p = OPEN_POLAR;
    // the net is fitted to the canvas less the strip at its top; place() shifts the picture down by half of it
    const tanV = Math.tan((FOV * Math.PI) / 360) * 0.88 * ((height - topClear()) / height);
    const tanH = Math.tan((FOV * Math.PI) / 360) * 0.88 * camera.aspect;
    v1.set(Math.sin(p) * Math.sin(a), Math.cos(p), Math.sin(p) * Math.cos(a)); // towards the camera
    v2.set(Math.cos(a), 0, -Math.sin(a)); // screen right
    v3.copy(v1).negate();
    v3.crossVectors(v2, v3); // screen up
    let d = 1;
    for (let i = 0; i < netPoints.length; i += 2) {
      const x = netPoints[i]!;
      const z = netPoints[i + 1]!;
      const along = x * v1.x + z * v1.z;
      const right = Math.abs(x * v2.x + z * v2.z);
      const up = Math.abs(x * v3.x + z * v3.z);
      d = Math.max(d, along + right / tanH, along + up / tanV);
    }
    distOpen = d;
  };

  const closedPose = (): void => {
    qClosed.setFromAxisAngle(UP, spin).multiply(TILT);
  };

  /** Work out where a net comes to rest: its root face down on the floor, its middle at the origin. */
  const adoptTree = (tree: FaceTree): void => {
    if (!solid) return;
    shownHinges = new Set<number>();
    for (const e of tree.hinge) if (e >= 0) shownHinges.add(e);
    closedPose();
    const n = solid.normals[tree.root]!;
    v1.set(n[0], n[1], n[2]).applyQuaternion(qClosed);
    qOpen.copy(q1.setFromUnitVectors(v1, DOWN)).multiply(qClosed);

    const flat = foldTransforms(solid, tree, 1);
    let count = 0;
    for (const face of solid.faces) count += face.length;
    netPoints = new Float32Array(count * 2);
    const m = new Matrix4();
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    let planeY = 0;
    let o = 0;
    solid.faces.forEach((face, f) => {
      m.fromArray(flat[f]!);
      for (const corner of face) {
        const p = solid!.vertices[corner]!;
        v1.set(p[0], p[1], p[2]).applyMatrix4(m).applyQuaternion(qOpen);
        netPoints[o++] = v1.x;
        netPoints[o++] = v1.z;
        minX = Math.min(minX, v1.x);
        maxX = Math.max(maxX, v1.x);
        minZ = Math.min(minZ, v1.z);
        maxZ = Math.max(maxZ, v1.z);
        if (f === tree.root) planeY = v1.y;
      }
    });
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    posOpen.set(-cx, FLOOR_GAP - planeY, -cz);
    netRadius = 0;
    let sxx = 0;
    let szz = 0;
    let sxz = 0;
    for (let i = 0; i < netPoints.length; i += 2) {
      const x = (netPoints[i]! -= cx);
      const z = (netPoints[i + 1]! -= cz);
      netRadius = Math.max(netRadius, Math.hypot(x, z));
      sxx += x * x;
      szz += z * z;
      sxz += x * z;
    }
    // Turn the camera so that a long net lies along the long side of the frame.
    const phi = 0.5 * Math.atan2(2 * sxz, sxx - szz);
    let long = 0;
    let short = 0;
    for (let i = 0; i < netPoints.length; i += 2) {
      const x = netPoints[i]!;
      const z = netPoints[i + 1]!;
      long = Math.max(long, Math.abs(x * Math.cos(phi) + z * Math.sin(phi)));
      short = Math.max(short, Math.abs(-x * Math.sin(phi) + z * Math.cos(phi)));
    }
    cam.azOpen = 0;
    if (long > short * 1.1) {
      const want = camera.aspect < 1 ? Math.PI / 2 - phi : -phi;
      let turn = (want - cam.az) % Math.PI;
      if (turn > Math.PI / 2) turn -= Math.PI;
      if (turn < -Math.PI / 2) turn += Math.PI;
      cam.azOpen = turn;
    }
    cam.polarOpen = OPEN_POLAR;
    cam.zoomOpen = 1;
    fitOpen();
  };

  // ---- placing the model and the camera ----

  const place = (): void => {
    closedPose();
    const group = model.group;
    if (shownTree && fold > 0) {
      group.quaternion.slerpQuaternions(qClosed, qOpen, smooth(fold / 0.5));
      group.position.lerpVectors(posClosed, posOpen, smooth(fold / 0.65));
    } else {
      group.quaternion.copy(qClosed);
      group.position.copy(posClosed);
    }
    group.updateMatrixWorld(true);

    const k = shownTree ? smooth(fold) : 0;
    const kd = shownTree ? smooth(fold / 0.7) : 0;
    const polar = lerp(cam.polarClosed, cam.polarOpen, k);
    const az = cam.az + cam.azOpen * k;
    const dist = lerp(distClosed * cam.zoomClosed, distOpen * cam.zoomOpen, kd);
    const ty = lerp(floatHeight, 0, k);
    camera.position.set(dist * Math.sin(polar) * Math.sin(az), ty + dist * Math.cos(polar), dist * Math.sin(polar) * Math.cos(az));
    camera.lookAt(0, ty, 0);
    camera.updateMatrixWorld(true);
    const shift = (topClear() / 2) * k;
    if (shift !== shiftNow || width !== shiftWidth || height !== shiftHeight) {
      shiftNow = shift;
      shiftWidth = width;
      shiftHeight = height;
      if (shift > 0) camera.setViewOffset(width, height, 0, -shift, width, height);
      else camera.clearViewOffset();
    }
    scenery.update(camera, lerp(6 + radius * 5, 10 + netRadius * 2.5, k));
    mvp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(group.matrixWorld);
  };

  // ---- projecting and picking ----

  /** Project a point of the model to canvas pixels; the result's z is its distance in front of the camera. */
  const project = (x: number, y: number, z: number, out: Vector3): Vector3 => {
    const e = mvp.elements;
    const w = e[3]! * x + e[7]! * y + e[11]! * z + e[15]!;
    const cx = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
    const cy = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
    return out.set((cx / w / 2 + 0.5) * width, (0.5 - cy / w / 2) * height, w);
  };

  let facing = new Uint8Array(0);

  /** Shut, an edge is in view when either of its faces looks at the camera: work out which faces do. Call after place(). */
  const lookFacing = (s: Solid): void => {
    if (facing.length !== s.faces.length) facing = new Uint8Array(s.faces.length);
    v3.copy(camera.position).sub(model.group.position).applyQuaternion(q1.copy(model.group.quaternion).invert());
    for (let f = 0; f < s.faces.length; f++) {
      const n = s.normals[f]!;
      const p = s.vertices[s.faces[f]![0]!]!;
      facing[f] = n[0] * (v3.x - p[0]) + n[1] * (v3.y - p[1]) + n[2] * (v3.z - p[2]) > 0 ? 1 : 0;
    }
  };

  /** The middle of every edge line that is drawn on the canvas now. */
  const spots = (): Spot[] => {
    const list: Spot[] = [];
    if (!solid) return list;
    place();
    const seg = model.edges.positions;
    const closed = fold === 0;
    if (closed) lookFacing(solid);
    for (let s = 0; s < solid.edges.length * 2; s++) {
      const e = s >> 1;
      if ((s & 1) === 1 && !model.isSplit(e)) continue;
      const o = s * 6;
      const p = project((seg[o]! + seg[o + 3]!) / 2, (seg[o + 1]! + seg[o + 4]!) / 2, (seg[o + 2]! + seg[o + 5]!) / 2, v1);
      if (p.z <= 0.01 || p.x < 0 || p.y < 0 || p.x > width || p.y > height) continue;
      const edge = solid.edges[e]!;
      list.push({ edge: e, copy: s & 1, x: p.x, y: p.y, behind: closed && facing[edge.f0] === 0 && facing[edge.f1] === 0 });
    }
    return list;
  };

  /** The edge nearest a point of the canvas within `reach` pixels, or null. */
  const pick = (px: number, py: number, reach: number): number | null => {
    if (!solid) return null;
    place();
    const seg = model.edges.positions;
    const closed = fold === 0;
    if (closed) lookFacing(solid);
    let best = -1;
    let bestHidden = true;
    let bestDist = Infinity;
    let bestDepth = Infinity;
    for (let s = 0; s < solid.edges.length * 2; s++) {
      const e = s >> 1;
      if ((s & 1) === 1 && !model.isSplit(e)) continue;
      const o = s * 6;
      const a = project(seg[o]!, seg[o + 1]!, seg[o + 2]!, v1);
      const b = project(seg[o + 3]!, seg[o + 4]!, seg[o + 5]!, v2);
      if (a.z <= 0.01 || b.z <= 0.01) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy;
      const t = len2 > 0 ? clamp(((px - a.x) * dx + (py - a.y) * dy) / len2, 0, 1) : 0;
      const dist = Math.hypot(px - (a.x + dx * t), py - (a.y + dy * t));
      const edge = solid.edges[e]!;
      const hidden = closed && facing[edge.f0] === 0 && facing[edge.f1] === 0;
      if (dist > (hidden ? reach / 2 : reach)) continue;
      const depth = a.z + (b.z - a.z) * t;
      // An edge in view beats one seen through the glass. Among edges about as near the finger,
      // the one nearer the camera wins; otherwise the one nearer the finger. (Shut, the faces
      // have already said which edges are in front, so there only a dead heat goes to depth.)
      let better: boolean;
      if (best < 0) better = true;
      else if (hidden !== bestHidden) better = !hidden;
      else if (Math.abs(dist - bestDist) <= (closed ? 1 : reach / 4)) better = depth < bestDepth;
      else better = dist < bestDist;
      if (better) {
        best = e;
        bestHidden = hidden;
        bestDist = dist;
        bestDepth = depth;
      }
    }
    return best < 0 ? null : best;
  };

  const setHover = (edge: number | null): void => {
    if (edge === hoverEdge) return;
    hoverEdge = edge;
    model.setOverlay('hover', edge, 1);
    canvas.style.cursor = edge === null ? '' : 'pointer';
    dirty = true;
  };

  const updateHover = (): void => {
    setHover(mouse && pointers.size === 0 ? pick(mouse.x, mouse.y, REACH_MOUSE_PX) : null);
  };

  // ---- the animation ----

  const writeFold = (): void => {
    if (!solid) return;
    model.writePositions(shownTree && fold > 0 ? foldTransforms(solid, shownTree, fold) : null);
    const nextSplit = shownTree ? smooth(fold / 0.1) : 0;
    if (nextSplit !== split) {
      split = nextSplit;
      model.writeColors(cuts, split, shownHinges);
    }
    model.setTintAmount(shownTree ? smooth((fold - 0.4) / 0.6) : 0);
  };

  /** Move everything on by `dt` seconds. True when the picture has changed. */
  const advance = (dt: number, now: number): boolean => {
    if (!solid) return false;
    let changed = false;
    const reduced = reducedMotion.matches;

    // the fold: close with the tree that is drawn before taking up another
    let foldMoved = false;
    for (let pass = 0; pass < 2; pass++) {
      if (shownKey !== wantKey && (fold <= 0 || !shownTree)) {
        shownTree = wantTree;
        shownKey = wantKey;
        shownHinges = null;
        fold = 0;
        if (shownTree) adoptTree(shownTree);
        foldMoved = true;
      }
      const swapping = shownKey !== wantKey;
      const goal = swapping || !shownTree ? 0 : targetFold;
      if (fold === goal) break;
      if (reduced) {
        fold = goal;
      } else {
        const speed = swapping ? (wantTree ? SPEED_SWAP : SPEED_CLOSE) : SPEED;
        const gap = goal - fold;
        const step = Math.min(speed, Math.abs(gap) * speed * 8 + 0.04) * dt;
        fold = Math.abs(gap) <= step ? goal : fold + Math.sign(gap) * step;
      }
      foldMoved = true;
      if (!reduced) break;
    }
    if (foldMoved) {
      writeFold();
      changed = true;
    }

    // the idle turn: only shut, only when the visitor has left it alone for a while
    const idle =
      !reduced && !shownTree && !wantTree && markedEdge === null && pointers.size === 0 && now - lastInput > IDLE_AFTER_MS;
    spinSpeed += ((idle ? IDLE_SPEED : 0) - spinSpeed) * Math.min(1, dt * 4);
    if (!idle && spinSpeed < 0.004) spinSpeed = 0;
    if (spinSpeed > 0) {
      spin += spinSpeed * dt;
      changed = true;
    }

    // a refused cut: white-hot, then gone
    if (flashEdgeId !== null) {
      const t = (now - flashStart) / FLASH_MS;
      if (t >= 1) {
        flashEdgeId = null;
        model.setOverlay('flash', null, 0);
      } else {
        model.setOverlay('flash', flashEdgeId, 1.6 * (1 - t * t));
      }
      changed = true;
    }
    return changed;
  };

  const frame = (time: number): void => {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const dt = lastTime < 0 ? 0 : Math.min(0.05, (time - lastTime) / 1000);
    lastTime = time;
    const changed = advance(dt, performance.now());
    if (!changed && !dirty) return;
    if (changed && mouse) updateHover();
    dirty = false;
    place();
    renderer.render(scene, camera);
    frames++;
  };

  // ---- input ----

  const local = (event: MouseEvent): Pointer => {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const zoomBy = (factor: number): void => {
    if (shownTree && fold > 0.5) cam.zoomOpen = clamp(cam.zoomOpen * factor, MIN_ZOOM, MAX_ZOOM);
    else cam.zoomClosed = clamp(cam.zoomClosed * factor, MIN_ZOOM, MAX_ZOOM);
    dirty = true;
  };

  const pinchSpan = (): number => {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    lastInput = performance.now();
    const p = local(event);
    pointers.set(event.pointerId, p);
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // a pointer that is already gone cannot be captured: nothing is lost
    }
    if (pointers.size === 1) {
      tap = { id: event.pointerId, x: p.x, y: p.y, time: lastInput, touch: event.pointerType !== 'mouse', moved: false };
    } else {
      tap = null;
      pinch = pinchSpan();
    }
    if (event.pointerType !== 'mouse') mouse = null;
    setHover(null);
  };

  const onPointerMove = (event: PointerEvent): void => {
    lastInput = performance.now();
    const p = local(event);
    const held = pointers.get(event.pointerId);
    if (!held) {
      if (event.pointerType === 'mouse') {
        mouse = p;
        updateHover();
      }
      return;
    }
    const dx = p.x - held.x;
    const dy = p.y - held.y;
    held.x = p.x;
    held.y = p.y;
    if (pointers.size === 1) {
      if (tap && !tap.moved) {
        if (Math.hypot(p.x - tap.x, p.y - tap.y) <= TAP_MOVE_PX) return;
        tap.moved = true;
      }
      cam.az -= dx * 0.0055;
      if (shownTree && fold > 0.5) cam.polarOpen = clamp(cam.polarOpen - dy * 0.0055, MIN_POLAR, MAX_POLAR);
      else cam.polarClosed = clamp(cam.polarClosed - dy * 0.0055, MIN_POLAR, MAX_POLAR);
      dirty = true;
    } else if (pointers.size === 2) {
      const span = pinchSpan();
      if (pinch > 0 && span > 0) zoomBy(pinch / span);
      pinch = span;
    }
  };

  const onPointerUp = (event: PointerEvent): void => {
    if (!pointers.delete(event.pointerId)) return;
    lastInput = performance.now();
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    pinch = 0;
    const wasTap = tap;
    tap = null;
    const p = local(event);
    if (event.pointerType === 'mouse') mouse = p;
    if (event.type === 'pointerup' && wasTap && wasTap.id === event.pointerId && !wasTap.moved && pointers.size === 0 && lastInput - wasTap.time < TAP_MS) {
      const edge = pick(p.x, p.y, wasTap.touch ? REACH_TOUCH_PX : REACH_MOUSE_PX);
      if (edge !== null && onTap) onTap(edge);
    }
    if (mouse) updateHover();
  };

  const onPointerLeave = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse' || pointers.has(event.pointerId)) return;
    mouse = null;
    setHover(null);
  };

  const onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    lastInput = performance.now();
    zoomBy(Math.exp(clamp(event.deltaY, -240, 240) * 0.0012));
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  // A lost context may come back only if the loss was not left to its default; when it is back
  // nothing has changed that would draw a frame, so ask for one.
  const onContextLost = (event: Event): void => {
    event.preventDefault();
  };
  const onContextRestored = (): void => {
    dirty = true;
  };
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  // ---- the View ----

  const resize = (): void => {
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    fitClosed();
    if (shownTree) fitOpen();
    dirty = true;
    // Setting the size cleared the drawing buffer, and this frame's turn to draw may have passed
    // (a ResizeObserver runs after it): draw now, or the browser shows an empty canvas.
    if (solid && !disposed) {
      place();
      renderer.render(scene, camera);
      frames++;
    }
  };

  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
  observer?.observe(canvas);
  resize();
  raf = requestAnimationFrame(frame);

  return {
    setState(state: ViewState): void {
      if (disposed) return;
      if (!solid || state.solid.id !== solid.id) {
        setHover(null);
        solid = state.solid;
        model.setSolid(solid);
        // the mark stays where it was put when the new solid has such an edge
        if (markedEdge !== null && markedEdge >= solid.edges.length) markedEdge = null;
        model.setOverlay('mark', markedEdge, 1);
        radius = 0;
        for (const p of solid.vertices) radius = Math.max(radius, Math.hypot(p[0], p[1], p[2]));
        floatHeight = radius + 0.85;
        posClosed.set(0, floatHeight, 0);
        shownTree = null;
        shownKey = '';
        shownHinges = null;
        fold = 0;
        split = 0;
        flashEdgeId = null;
        cam.zoomClosed = 1;
        fitClosed();
      }
      cuts = state.cuts;
      targetFold = clamp(state.fold, 0, 1);
      wantTree = state.tree;
      wantKey = treeKey(state.tree);
      model.setBlocked(state.blocked ?? NO_EDGES);
      model.writeColors(cuts, split, shownHinges);
      model.writeTints(state.overlapping);
      dirty = true;
    },

    onEdgeTap(handler: (edgeId: number) => void): void {
      onTap = handler;
    },

    flashEdge(edgeId: number): void {
      if (!solid || edgeId < 0 || edgeId >= solid.edges.length) return;
      flashEdgeId = edgeId;
      flashStart = performance.now();
      dirty = true;
    },

    edgeScreenPosition(edgeId: number): Vec2 | null {
      if (!solid || edgeId < 0 || edgeId >= solid.edges.length) return null;
      place();
      const seg = model.edges.positions;
      const o = edgeId * 12;
      const p = project((seg[o]! + seg[o + 3]!) / 2, (seg[o + 1]! + seg[o + 4]!) / 2, (seg[o + 2]! + seg[o + 5]!) / 2, v1);
      if (p.z <= 0.01 || p.x < 0 || p.y < 0 || p.x > width || p.y > height) return null;
      return [p.x, p.y];
    },

    markEdge(edgeId: number | null): void {
      const next = edgeId !== null && Number.isInteger(edgeId) && edgeId >= 0 && (!solid || edgeId < solid.edges.length) ? edgeId : null;
      if (next === markedEdge) return;
      markedEdge = next;
      markedCopy = next !== null && nextCopy.edge === next ? nextCopy.copy : 0;
      model.setOverlay('mark', next, 1);
      dirty = true;
    },

    neighbourEdge(from: number | null, direction: 'left' | 'right' | 'up' | 'down'): number | null {
      const list = spots();
      let origin: Spot | undefined;
      if (from !== null) {
        const mine = list.filter((s) => s.edge === from);
        origin = mine.find((s) => s.copy === (from === markedEdge ? markedCopy : 0)) ?? mine[0];
      }
      let best: Spot | null = null;
      let bestScore = Infinity;
      if (!origin) {
        // a start: the edge nearest the middle of the canvas, one in view before one behind the glass
        for (const s of list) {
          const score = Math.hypot(s.x - width / 2, s.y - height / 2) + (s.behind ? 1e6 : 0);
          if (score < bestScore) {
            best = s;
            bestScore = score;
          }
        }
      } else {
        const [ux, uy] = STEP[direction];
        for (const s of list) {
          if (s.edge === origin.edge) continue;
          const dx = s.x - origin.x;
          const dy = s.y - origin.y;
          const along = dx * ux + dy * uy;
          if (along <= 0.5) continue;
          const across = Math.abs(dx * uy - dy * ux);
          // within 45 degrees of the direction the nearest wins; outside it, only when nothing is
          // within, and then straying costs twice what distance does. A dead heat goes to the
          // edge in view.
          const score = (across <= along ? Math.hypot(dx, dy) : 1e6 + along + across * 3) + (s.behind ? 1 : 0);
          if (score < bestScore) {
            best = s;
            bestScore = score;
          }
        }
        if (!best) return from;
      }
      if (!best) return null;
      // remembered for the next step only if the caller goes on to mark this edge
      nextCopy = { edge: best.edge, copy: best.copy };
      return best.edge;
    },

    currentFold: () => fold,
    frameCount: () => frames,
    resize,

    dispose(): void {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      observer?.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      canvas.style.cursor = '';
      pointers.clear();
      scene.remove(model.group);
      model.dispose();
      scenery.dispose();
      renderer.dispose();
    },
  };
}
