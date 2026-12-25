// The picture: owns the renderer and the camera, and turns a ViewFrame into instances. See architecture.md, "The picture".
import { Color, Group, type Mesh, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import {
  type Board, type Burst, type Film, type Insets, type NetNode, type NetSnapshot, type ThemeId, type Vec2, type ViewApi, type ViewFrame,
} from '../contracts';
import { BANG, BUBBLE, Bubbles, DROPLET, HALO, HOLD, Marks, Particles, RING, SPOT, STAR, TIP } from './effects';
import { Films, Ghost } from './films';
import { FILM_H, makeShared, PICK_H, setHex, turn } from './glsl';
import { Props } from './props';
import { THEMES } from './themes';
import { Tray, TRAY_OUT } from './tray';

/** Camera off vertical: in a wide space, and in a tall one, where a steeper look fills more of it. */
const TILT_WIDE = 35 * Math.PI / 180;
const TILT_TALL = 21 * Math.PI / 180;
const SLOTS = 64;
const POPS = 10;
/** radius of the target ring under a finger, CSS px */
const FINGER = 38;

/** Points that must stay in sight: the rim with its corners cut, its foot, and the tops of the farthest pins. */
const BOUNDS: [number, number, number][] = [];
for (const sx of [-1, 1]) {
  for (const sz of [-1, 1]) {
    for (const y of [0.5, -0.3]) BOUNDS.push([sx * TRAY_OUT, y, sz * TRAY_OUT * 0.8], [sx * TRAY_OUT * 0.8, y, sz * TRAY_OUT]);
    BOUNDS.push([sx * 5, FILM_H + 0.33, sz * 5.1]);
  }
}

const hex = (h: string) => setHex(new Color(), h);
const WHITE = hex('#ffffff');
const GOLD = hex('#ffd23f');
const WARN = hex('#ff9f1c');
const BAD = hex('#ff3b3b');
const DOOM = hex('#ff4a1f');
// the light of the afternoon and of the evening
const HONEY = hex('#ffe3a1');
const ROSE = hex('#ffb59c');
const DUSK = hex('#9d8be0');
const GLOW = hex('#ffc48f');

export function createView(canvas: HTMLCanvasElement): ViewApi {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL2 is not available');
  const renderer = new WebGLRenderer({ canvas, context: gl, antialias: true });
  const scene = new Scene();
  const root = new Group(), boardRoot = new Group();
  scene.add(root);
  root.add(boardRoot);
  const camera = new PerspectiveCamera(26, 1, 1, 200);
  const shared = makeShared();

  const tray = new Tray(root, boardRoot, shared);
  const props = new Props(boardRoot, shared);
  const films = new Films(boardRoot, shared);
  const ghost = new Ghost(boardRoot, shared);
  const floorMarks = new Marks(boardRoot, shared, true);
  const topMarks = new Marks(boardRoot, shared, false);
  const bubbles = new Bubbles(root, shared);
  const particles = new Particles(root, shared);

  // ---- state
  const insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  let width = 1, height = 1, ratio = 1, ratioCap = 2;
  const targetZ = 0;
  let tilt = TILT_WIDE, distance = 30, unitsPerPixel = 0.03, halfW = 8, halfD = 8, middleZ = 0;
  let reduced = false, disposed = false;
  let time = 0, board: Board | null = null;
  let trayIn = 0, trayV = 0;
  // the light of the run: 0 morning, 1 afternoon, 2 evening, and the way between them
  let waterFrom = 0, waterTo = 0, waterT = 1, waterNow = 0, drawn = false;
  let theme = THEMES.lagoon;
  const accents: Color[] = [];
  const v = new Vector3();

  // memory of each film between frames, for its bow and its birth
  const slotId = new Int32Array(SLOTS).fill(-1);
  const slotX = new Float32Array(SLOTS), slotY = new Float32Array(SLOTS);
  const bow = new Float32Array(SLOTS), bowV = new Float32Array(SLOTS), slotAge = new Float32Array(SLOTS);
  const seen = new Uint8Array(SLOTS);
  // where the films were in the last frame (ax, ay, bx, by), for the shower
  const last = new Float32Array(SLOTS * 4);
  let lastN = 0;
  let dragBow = 0, dragV = 0, dragX = 0, dragY = 0, dragOn = false;
  // films that are breaking: ax, ay, bx, by, age
  const pops = new Float32Array(POPS * 5).fill(9);
  let nextPop = 0;

  // ---- camera
  function place(yaw: number, pitch: number): void {
    const a = tilt + pitch, r = distance * Math.sin(a);
    camera.position.set(r * Math.sin(yaw), distance * Math.cos(a), targetZ + r * Math.cos(yaw));
    camera.lookAt(0, 0, targetZ);
    camera.updateMatrixWorld();
  }

  // bounds of the projected tray, in units of half the canvas height
  let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  function measure(): void {
    place(0, 0);
    x0 = y0 = 1e9;
    x1 = y1 = -1e9;
    const t = Math.tan(camera.fov * Math.PI / 360);
    for (const [px, py, pz] of BOUNDS) {
      v.set(px, py, pz);
      v.applyMatrix4(camera.matrixWorldInverse);
      const x = v.x / -v.z / t, y = v.y / -v.z / t;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }

  function fit(): void {
    const w = Math.max(80, width - insets.left - insets.right), h = Math.max(80, height - insets.top - insets.bottom);
    const margin = Math.min(w, h) * 0.02, half = height / 2;
    const wide = Math.min(1, Math.max(0, (w / h - 0.72) / 0.4));
    tilt = TILT_TALL + (TILT_WIDE - TILT_TALL) * wide * wide * (3 - 2 * wide);
    camera.clearViewOffset();
    camera.aspect = width / height;
    let lo = 8, hi = 160;
    for (let i = 0; i < 30; i++) {
      distance = (lo + hi) / 2;
      measure();
      if ((x1 - x0) * half > w - 2 * margin || (y1 - y0) * half > h - 2 * margin) lo = distance;
      else hi = distance;
    }
    distance = hi;
    measure();
    camera.near = Math.max(0.5, distance - 14);
    camera.far = distance + 90;
    // slide the picture so that the tray's bounds sit in the middle of the free space
    const cx = insets.left + w / 2 - (x0 + x1) / 2 * half, cy = insets.top + h / 2 + (y0 + y1) / 2 * half;
    camera.setViewOffset(width, height, width / 2 - cx, height / 2 - cy, width, height);
    camera.updateProjectionMatrix();
    const a = toScreen({ x: -0.5, y: 0 }), b = toScreen({ x: 0.5, y: 0 });
    unitsPerPixel = 1 / Math.max(1e-3, b.x - a.x);
    shared.uPpu.value = 1 / unitsPerPixel;
    // the ground in sight, for the bubbles
    const p = toBoardLocal(width, height / 2), q = toBoardLocal(width / 2, 0), s = toBoardLocal(width / 2, height);
    halfW = Math.max(2, Math.abs(p.x));
    halfD = Math.max(2, (q.y - s.y) / 2);
    middleZ = -(q.y + s.y) / 2;
  }

  /** canvas pixels to the picking plane */
  function toBoardLocal(px: number, py: number): Vec2 {
    v.set(px / width * 2 - 1, 1 - py / height * 2, 0.5).unproject(camera).sub(camera.position);
    const k = (PICK_H - camera.position.y) / v.y;
    return { x: camera.position.x + v.x * k, y: -(camera.position.z + v.z * k) };
  }
  function toBoard(clientX: number, clientY: number): Vec2 {
    const r = canvas.getBoundingClientRect();
    return toBoardLocal(clientX - r.left, clientY - r.top);
  }
  function toScreen(p: Vec2): Vec2 {
    const r = canvas.getBoundingClientRect();
    v.set(p.x, PICK_H, -p.y).project(camera);
    return { x: r.left + (v.x + 1) / 2 * width, y: r.top + (1 - v.y) / 2 * height };
  }

  function resize(): void {
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    ratio = Math.min(window.devicePixelRatio || 1, ratioCap);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    shared.uView.value.set(width, height);
    shared.uDpr.value = ratio;
    fit();
  }

  // ---- frame time: step the pixel ratio down when frames run long
  let lastNow = 0, slow = 0, frames = 0;
  function watch(): void {
    const now = performance.now(), d = now - lastNow;
    lastNow = now;
    if (d > 250) return;
    frames++;
    slow += d > 22 ? 1 : 0;
    if (frames < 60) return;
    if (slow > 36 && ratio > 1) {
      ratioCap = ratio > 1.5 ? 1.5 : ratio > 1.25 ? 1.25 : 1;
      resize();
    }
    frames = slow = 0;
  }

  // ---- films
  function nodeOf(net: NetSnapshot, id: number): NetNode | null {
    for (let i = 0; i < net.nodes.length; i++) if (net.nodes[i]!.id === id) return net.nodes[i]!;
    return null;
  }
  function slotOf(id: number): number {
    let free = -1;
    for (let i = 0; i < SLOTS; i++) {
      if (slotId[i] === id) return i;
      if (free < 0 && slotId[i] === -1) free = i;
    }
    return free < 0 ? -1 : -2 - free;
  }

  function drawFilm(net: NetSnapshot, film: Film, hot: boolean, doomed: boolean, dt: number): void {
    const a = nodeOf(net, film.a), b = nodeOf(net, film.b);
    if (!a || !b) return;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    let s = slotOf(film.id);
    if (s === -1) return;
    if (s < 0) {
      s = -2 - s;
      slotId[s] = film.id;
      slotX[s] = mx;
      slotY[s] = my;
      bow[s] = 0;
      bowV[s] = reduced ? 0 : film.id % 2 ? 1.6 : -1.6;
      slotAge[s] = 0;
    }
    seen[s] = 1;
    slotAge[s]! += dt;
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    if (reduced) bow[s] = 0;
    else {
      // side in the shader is (-dz, dx) in world x, z with z = -y
      const speed = ((mx - slotX[s]!) * dy + (my - slotY[s]!) * -dx) / len / dt;
      const reach = Math.min(0.3, len * 0.16);
      const want = Math.max(-reach, Math.min(reach, -speed * 0.09));
      bowV[s]! += ((want - bow[s]!) * 260 - bowV[s]! * 13) * dt;
      bow[s] = Math.max(-reach, Math.min(reach, bow[s]! + bowV[s]! * dt));
    }
    slotX[s] = mx;
    slotY[s] = my;
    const flash = reduced ? 0 : 0.8 * Math.exp(-slotAge[s]! * 5);
    if (doomed) {
      // trembles, frays and glows red, with a burst mark that swells at its middle
      const k = reduced ? 0 : Math.min(0.10, len * 0.05), shake = k * (Math.sin(time * 71) + 0.6 * Math.sin(time * 113 + 1));
      films.push(a.x, a.y, b.x, b.y, bow[s]! + shake, film.id * 0.37 % 5, 0, 1, DOOM, 0.72, 2, 1, 1.5);
      const at = 0.75 * (bow[s]! + shake) / len;
      topMarks.push(BANG, mx + dy * at, my - dx * at, Math.max(0.34, 13 * unitsPerPixel) * (reduced ? 1 : 1 + 0.16 * Math.sin(time * 13)), DOOM, 1);
    } else films.push(a.x, a.y, b.x, b.y, bow[s]!, film.id * 0.37 % 5, flash + (hot ? 0.12 : 0), 1, WHITE, 0, 0, 1, hot ? 1.35 : 1);
    if (lastN < SLOTS) {
      const k = lastN++ * 4;
      last[k] = a.x;
      last[k + 1] = a.y;
      last[k + 2] = b.x;
      last[k + 3] = b.y;
    }
  }

  function drawDrag(d: NonNullable<ViewFrame['drag']>, dt: number): void {
    const dx = d.to.x - d.from.x, dy = d.to.y - d.from.y, len = Math.hypot(dx, dy);
    const mx = (d.from.x + d.to.x) / 2, my = (d.from.y + d.to.y) / 2;
    if (!dragOn) dragBow = dragV = 0;
    else if (!reduced && len > 0.05) {
      const speed = ((mx - dragX) * dy + (my - dragY) * -dx) / len / dt, reach = Math.min(0.4, len * 0.16);
      const want = Math.max(-reach, Math.min(reach, -speed * 0.06));
      dragV += ((want - dragBow) * 200 - dragV * 12) * dt;
      dragBow = Math.max(-reach, Math.min(reach, dragBow + dragV * dt));
    } else dragBow = 0;
    dragOn = true;
    dragX = mx;
    dragY = my;
    const c = d.state === 'bad' ? BAD : d.state === 'ring' ? WARN : WHITE;
    if (len > 0.02) {
      if (d.state === 'loose') films.push(d.from.x, d.from.y, d.to.x, d.to.y, dragBow, 1, 0, 0.3, c, 0.6, 0, 0.8, 0.8);
      else if (d.state === 'ok') films.push(d.from.x, d.from.y, d.to.x, d.to.y, dragBow, 1, 0.12, 1, c, 0, 0, 1, 1.25);
      else if (d.state === 'ring') films.push(d.from.x, d.from.y, d.to.x, d.to.y, dragBow, 1, 0, 1, c, 0.5, 0, 1, 1.25);
      else films.push(d.from.x, d.from.y, d.to.x, d.to.y, 0, 1, 0, 0.16, c, 1, 1, 1, 1.4);
    }
    const r = d.state === 'loose' ? 0.17 : 0.21;
    topMarks.push(TIP, d.to.x, d.to.y, Math.max(r, 7 * unitsPerPixel), c, 1);
  }

  function drawPops(dt: number): void {
    for (let i = 0; i < POPS; i++) {
      const k = i * 5, age = pops[k + 4]! + dt, T = 0.16;
      pops[k + 4] = age;
      if (age >= T) continue;
      // it opens in the middle and both halves run home
      const u = age / T, g = 0.5 * (1 - u) ** 1.5;
      const ax = pops[k]!, ay = pops[k + 1]!, bx = pops[k + 2]!, by = pops[k + 3]!;
      films.push(ax, ay, ax + (bx - ax) * g, ay + (by - ay) * g, 0.12 * Math.sin(u * 20), i, 0.9, 1 - u * 0.5, WHITE, 0, 0, 1, 1.4);
      films.push(bx, by, bx + (ax - bx) * g, by + (ay - by) * g, -0.12 * Math.sin(u * 20), i, 0.9, 1 - u * 0.5, WHITE, 0, 0, 1, 1.4);
    }
  }

  // ---- effects
  const rnd = (a: number, b: number) => a + (b - a) * Math.random();
  function burst(kind: Burst, a: Vec2, b?: Vec2): void {
    const few = reduced ? 0.35 : 1;
    if (kind === 'pop' || kind === 'thorn') {
      const e = b ?? a, dx = e.x - a.x, dy = e.y - a.y, len = Math.hypot(dx, dy);
      const k = nextPop * 5;
      nextPop = (nextPop + 1) % POPS;
      if (len > 0.05) {
        pops[k] = a.x;
        pops[k + 1] = a.y;
        pops[k + 2] = e.x;
        pops[k + 3] = e.y;
        pops[k + 4] = 0;
      }
      const n = Math.round(Math.min(46, 12 + len * 9) * few);
      const nx = len > 0.05 ? -dy / len : 0, ny = len > 0.05 ? dx / len : 0;
      for (let i = 0; i < n; i++) {
        const u = (i + Math.random()) / n, side = rnd(-1, 1), wait = Math.abs(u - 0.5) * 0.12;
        const c = kind === 'thorn' && i % 3 === 0 ? BAD : i % 4 === 0 ? accents[i % accents.length]! : WHITE;
        particles.add(
          i % 6 === 5 ? BUBBLE : DROPLET, a.x + dx * u, rnd(0.35, 1) * FILM_H, -(a.y + dy * u),
          nx * side * 1.7 + rnd(-0.6, 0.6), rnd(1.4, 4.2), -ny * side * 1.7 + rnd(-0.6, 0.6),
          i % 6 === 5 ? rnd(0.24, 0.46) : rnd(0.15, 0.34), i % 6 === 5 ? rnd(0.8, 1.4) : rnd(0.5, 0.85), wait, c,
        );
      }
      tray.ripple(a.x + dx / 2, a.y + dy / 2, reduced ? 0.4 : 1);
      if (kind === 'thorn') props.anger(a.x, a.y, e.x, e.y);
    } else if (kind === 'perfect') {
      const n = Math.round(300 * few), m = Math.max(1, lastN);
      let total = 0;
      for (let i = 0; i < lastN; i++) total += segment(i);
      for (let i = 0; i < n; i++) {
        let x = a.x, y = a.y;
        if (lastN > 0 && total > 0) {
          let at = (i + Math.random()) / n * total, s = 0;
          while (s < m - 1 && at > segment(s)) at -= segment(s++);
          const k = s * 4, u = Math.min(1, at / (segment(s) || 1));
          x = last[k]! + (last[k + 2]! - last[k]!) * u;
          y = last[k + 1]! + (last[k + 3]! - last[k + 1]!) * u;
        }
        const wait = reduced ? 0 : Math.hypot(x - a.x, y - a.y) * 0.05 + rnd(0, 0.45), bub = i % 4 === 3;
        particles.add(
          bub ? BUBBLE : STAR, x, FILM_H, -y, rnd(-1.4, 1.4), bub ? rnd(0.8, 2.4) : rnd(3, 8.2), rnd(-1.4, 1.4),
          bub ? rnd(0.2, 0.6) : rnd(0.34, 0.95), bub ? rnd(1.4, 2.6) : rnd(1.1, 2.1), wait,
          i % 7 === 0 ? WHITE : i % 9 === 0 ? accents[i % accents.length]! : GOLD,
        );
      }
      tray.ripple(a.x, a.y, reduced ? 0.5 : 1.6);
      if (board) for (const p of board.pins) props.hopAt(p.x, p.y);
    } else {
      const join = kind === 'join', n = Math.round((join ? 9 : 6) * few);
      tray.ripple(a.x, a.y, (join ? 1.2 : 0.7) * (reduced ? 0.4 : 1));
      if (join) props.hopAt(a.x, a.y);
      for (let i = 0; i < n; i++) {
        const t = (i + rnd(0, 0.6)) / n * 6.28, s = join ? 1.7 : 1.1;
        particles.add(
          join && i % 3 ? STAR : BUBBLE, a.x, FILM_H, -a.y, Math.cos(t) * s, rnd(0.8, 1.8), Math.sin(t) * s,
          rnd(0.26, 0.48), rnd(0.45, 0.8), 0, join ? accents[i % accents.length]! : WHITE,
        );
      }
    }
  }
  function segment(i: number): number {
    const k = i * 4;
    return Math.hypot(last[k + 2]! - last[k]!, last[k + 3]! - last[k + 1]!);
  }

  // ---- the frame
  function render(frame: ViewFrame, rawDt: number): void {
    if (disposed) return;
    watch();
    const dt = Math.min(0.05, Math.max(0.0005, rawDt));
    time += dt;
    shared.uTime.value = reduced ? time * 0.25 : time;

    drawn = true;
    if (waterT < 1) {
      waterT = Math.min(1, waterT + dt);
      paintLight(waterFrom + (waterTo - waterFrom) * waterT * waterT * (3 - 2 * waterT));
    }

    const want = board ? 1 : 0;
    if (reduced) trayIn = want;
    else {
      trayV += ((want - trayIn) * 170 - trayV * 17) * dt;
      trayIn += trayV * dt;
    }
    if (trayIn < 0.02 && want === 0) trayIn = trayV = 0;
    boardRoot.visible = trayIn > 0.02;
    boardRoot.scale.setScalar(Math.max(0.001, trayIn));
    shared.uTray.value = Math.max(0, trayIn);

    if (reduced) place(0, 0);
    else place(0.011 * Math.sin(time * 0.31), 0.007 * Math.sin(time * 0.23 + 1));

    const net = frame.net;
    seen.fill(0);
    lastN = 0;
    films.begin();
    floorMarks.begin();
    topMarks.begin();
    const hover = frame.hover;
    for (let i = 0; i < net.films.length; i++) {
      const f = net.films[i]!;
      drawFilm(net, f, !frame.drag && hover !== null && hover.type === 'film' && hover.film === f.id, frame.doomed !== undefined && frame.doomed.includes(f.id), dt);
    }
    for (let i = 0; i < SLOTS; i++) if (!seen[i]) slotId[i] = -1;
    if (frame.drag) drawDrag(frame.drag, dt);
    else dragOn = false;
    drawPops(dt);
    films.end();

    props.beginBeads();
    for (let i = 0; i < net.nodes.length; i++) {
      const n = net.nodes[i]!;
      if (n.pin < 0) props.bead(n.x, n.y, 1);
    }
    props.endBeads();

    ghost.set(frame.ghost);
    if (frame.mark) floorMarks.push(SPOT, frame.mark.x, frame.mark.y, 1.0, GOLD, 1);
    if (reduced && board) {
      for (let i = 0; i < board.pins.length; i++) {
        const p = board.pins[i]!;
        if (frame.lonely.includes(p.id)) floorMarks.push(HALO, p.x, p.y, 0.72, WHITE, 1);
      }
    }
    if (hover && frame.drag) {
      // the pulled film will hold here: a target wide enough to show round a fingertip
      const c = frame.drag.state === 'bad' ? BAD : frame.drag.state === 'ring' ? WARN : WHITE;
      topMarks.push(HOLD, hover.x, hover.y, Math.max(0.8, FINGER * unitsPerPixel) * (reduced ? 1 : 1 + 0.05 * Math.sin(time * 7)), c, 1);
    } else if (hover) {
      const pulse = reduced ? 1 : 1 + 0.06 * Math.sin(time * 6);
      const r = hover.type === 'pin' ? 0.56 : 0.30;
      topMarks.push(RING, hover.x, hover.y, Math.max(r, (hover.type === 'pin' ? 17 : 10) * unitsPerPixel) * pulse, WHITE, 1);
    }
    floorMarks.end();
    topMarks.end();

    const land = props.step(frame.lonely, time, dt);
    if (land >= 0 && board) {
      const p = board.pins[land]!;
      tray.ripple(p.x, p.y, 1);
      for (let i = 0; i < 5; i++) {
        const t = i * 1.257 + land;
        particles.add(DROPLET, p.x + 0.3 * Math.cos(t), 0.1, -p.y + 0.3 * Math.sin(t), 1.3 * Math.cos(t), rnd(1.6, 2.6), 1.3 * Math.sin(t), rnd(0.1, 0.17), 0.5, 0, WHITE);
      }
    }
    tray.step(dt);
    bubbles.step(reduced ? time * 0.3 : time, dt, board === null, halfW, halfD, middleZ);
    particles.step(dt);
    renderer.render(scene, camera);
  }

  /** Colours the light for a water between 0 and 2, all from the theme's own colours. */
  function paintLight(water: number): void {
    waterNow = water;
    const noon = 1 - Math.abs(water - 1), eve = Math.max(0, water - 1);
    const a = setHex(shared.uGroundA.value, theme.groundA), b = setHex(shared.uGroundB.value, theme.groundB);
    a.lerp(HONEY, 0.72 * noon).lerp(ROSE, 0.80 * eve);
    turn(b, DUSK, 0.52 * eve, 1 + 0.12 * noon - 0.28 * eve, 1 + 0.02 * noon - 0.03 * eve).lerp(HONEY, 0.16 * noon);
    shared.uSun.value.copy(WHITE).lerp(HONEY, 0.55 * noon).lerp(GLOW, 0.6 * eve);
    shared.uWater.value = water;
    tray.light(noon, eve, DUSK);
  }

  function setTheme(id: ThemeId): void {
    const t = theme = THEMES[id];
    setHex(shared.uInk.value, t.ink);
    tray.setTheme(t);
    paintLight(waterNow);
    props.setTheme(t);
    accents.length = 0;
    for (const c of t.pins) accents.push(hex(c));
  }

  setTheme('lagoon');
  resize();

  return {
    setInsets(i: Insets): void {
      Object.assign(insets, i);
      fit();
    },
    setTheme,
    setWater(water: number): void {
      const to = Math.max(0, Math.min(2, water));
      if (to === waterTo) return;
      waterFrom = drawn ? waterNow : to;
      waterTo = to;
      waterT = 0;
    },
    setReducedMotion(on: boolean): void {
      reduced = on;
      props.still = on;
    },
    setBoard(next: Board | null, falling = true): void {
      board = next;
      // film ids start again with each net; pins moved by hand keep theirs, and the films their wobble
      if (falling) slotId.fill(-1);
      if (next) props.setBoard(next, falling);
    },
    render,
    burst,
    toBoard,
    toScreen,
    get unitsPerPixel(): number {
      return unitsPerPixel;
    },
    resize,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      scene.traverse((o) => {
        const m = o as Mesh & { dispose?: () => void };
        m.geometry?.dispose();
        if (m.material) for (const x of Array.isArray(m.material) ? m.material : [m.material]) x.dispose();
        m.dispose?.();
      });
      renderer.dispose();
    },
  };
}
