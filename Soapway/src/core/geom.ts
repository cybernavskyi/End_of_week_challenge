import type { Thorn, Vec2 } from '../contracts';

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Share of the way from a to b at which the segment comes nearest to p, 0 to 1. */
export function nearestT(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-18) return 0;
  return Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
}

export function lerp(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** Distance from p to the segment ab. */
export function segDist(p: Vec2, a: Vec2, b: Vec2): number {
  const t = nearestT(p, a, b);
  return Math.hypot(a.x + (b.x - a.x) * t - p.x, a.y + (b.y - a.y) * t - p.y);
}

/** Does the segment ab touch a thorn? `extra` widens every thorn. */
export function hitsThorn(a: Vec2, b: Vec2, thorns: readonly Thorn[], extra = 0): boolean {
  for (const t of thorns) if (segDist(t, a, b) <= t.r + extra) return true;
  return false;
}

/** Length of the sum of the unit vectors from o to a and from o to b: above 1 when they are closer than 120 degrees. */
export function pull(o: Vec2, a: Vec2, b: Vec2): number {
  const ax = a.x - o.x;
  const ay = a.y - o.y;
  const bx = b.x - o.x;
  const by = b.y - o.y;
  const la = Math.hypot(ax, ay) || 1e-12;
  const lb = Math.hypot(bx, by) || 1e-12;
  return Math.hypot(ax / la + bx / lb, ay / la + by / lb);
}

/** Where the open segments ab and cd cross: t along ab, s along cd. */
export function crossing(a: Vec2, b: Vec2, c: Vec2, d: Vec2): { t: number; s: number } | null {
  const rx = b.x - a.x;
  const ry = b.y - a.y;
  const qx = d.x - c.x;
  const qy = d.y - c.y;
  const det = rx * qy - ry * qx;
  if (Math.abs(det) < 1e-9) return null;
  const t = ((c.x - a.x) * qy - (c.y - a.y) * qx) / det;
  const s = ((c.x - a.x) * ry - (c.y - a.y) * rx) / det;
  return t > 1e-6 && t < 1 - 1e-6 && s > 1e-6 && s < 1 - 1e-6 ? { t, s } : null;
}
