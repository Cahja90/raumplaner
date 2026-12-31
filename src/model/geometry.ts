import type { Furniture, Vec2 } from './types';

export const EPS = 0.01;

export function add(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}
export function sub(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}
export function scale(a: Vec2, s: number): Vec2 {
  return { x: a.x * s, y: a.y * s };
}
export function dot(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.y * b.y;
}
export function len(a: Vec2): number {
  return Math.hypot(a.x, a.y);
}
export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
export function norm(a: Vec2): Vec2 {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l };
}
export function rot90(a: Vec2): Vec2 {
  return { x: -a.y, y: a.x };
}

export function snap(value: number, grid = 10): number {
  return Math.round(value / grid) * grid;
}

export function snapPoint(p: Vec2, grid = 10): Vec2 {
  return { x: snap(p.x, grid), y: snap(p.y, grid) };
}

/** Closest point on segment ab to p, plus t in [0,1] and distance. */
export function projectOnSegment(
  p: Vec2,
  a: Vec2,
  b: Vec2,
): { point: Vec2; t: number; dist: number } {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  const t = l2 < EPS ? 0 : Math.min(1, Math.max(0, dot(sub(p, a), ab) / l2));
  const point = add(a, scale(ab, t));
  return { point, t, dist: dist(p, point) };
}

export function pointInPolygon(p: Vec2, verts: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
    const xi = verts[i].x,
      yi = verts[i].y;
    const xj = verts[j].x,
      yj = verts[j].y;
    const hit = yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi + 1e-12) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

/** Floor area in square metres. Plan units are centimetres. */
export function room_area_m2(verts: Vec2[]): number {
  return Math.abs(polygonArea(verts)) / 10000;
}

export function plan_area_m2(rooms: { vertices: Vec2[] }[]): number {
  return rooms.reduce((sum, room) => sum + room_area_m2(room.vertices), 0);
}

/** Signed area (positive if CCW). */
export function polygonArea(verts: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < verts.length; i++) {
    const j = (i + 1) % verts.length;
    a += verts[i].x * verts[j].y - verts[j].x * verts[i].y;
  }
  return a / 2;
}

export function ensureCcw(verts: Vec2[]): Vec2[] {
  return polygonArea(verts) < 0 ? [...verts].reverse() : verts;
}

export function polygonBounds(verts: Vec2[]): { min: Vec2; max: Vec2 } {
  const min = { x: Infinity, y: Infinity };
  const max = { x: -Infinity, y: -Infinity };
  for (const v of verts) {
    min.x = Math.min(min.x, v.x);
    min.y = Math.min(min.y, v.y);
    max.x = Math.max(max.x, v.x);
    max.y = Math.max(max.y, v.y);
  }
  return { min, max };
}

export function planBounds(rooms: { vertices: Vec2[] }[], furniture: Furniture[]) {
  const pts: Vec2[] = [];
  for (const r of rooms) pts.push(...r.vertices);
  for (const f of furniture) pts.push({ x: f.x, y: f.y });
  if (!pts.length) return { min: { x: 0, y: 0 }, max: { x: 400, y: 400 } };
  return polygonBounds(pts);
}

export function edgeAt(verts: Vec2[], i: number): { a: Vec2; b: Vec2 } {
  return { a: verts[i], b: verts[(i + 1) % verts.length] };
}

export function edgeLength(verts: Vec2[], i: number): number {
  const { a, b } = edgeAt(verts, i);
  return dist(a, b);
}

/** Move vertex j so that edge i has the given length (cm). Keeps vertex i fixed. */
export function setEdgeLength(verts: Vec2[], i: number, length: number): Vec2[] {
  const out = verts.map((v) => ({ ...v }));
  const a = out[i];
  const j = (i + 1) % out.length;
  const b = out[j];
  const d = dist(a, b);
  if (d < EPS) return out;
  const n = scale(sub(b, a), length / d);
  out[j] = add(a, n);
  return out;
}

/** Axis-aligned footprint of a rotated rectangle (centre, size, rot deg). */
export function furnitureCorners(f: Furniture): Vec2[] {
  const rad = (f.rot * Math.PI) / 180;
  const c = Math.cos(rad),
    s = Math.sin(rad);
  const hw = f.w / 2,
    hd = f.d / 2;
  const local = [
    { x: -hw, y: -hd },
    { x: hw, y: -hd },
    { x: hw, y: hd },
    { x: -hw, y: hd },
  ];
  return local.map((p) => ({
    x: f.x + p.x * c - p.y * s,
    y: f.y + p.x * s + p.y * c,
  }));
}

export function furnitureAabb(f: Furniture): { min: Vec2; max: Vec2 } {
  return polygonBounds(furnitureCorners(f));
}

/** SAT overlap test for two convex quads. */
export function polygonsOverlap(a: Vec2[], b: Vec2[]): boolean {
  const tests = [a, b];
  for (const poly of tests) {
    for (let i = 0; i < poly.length; i++) {
      const e = sub(poly[(i + 1) % poly.length], poly[i]);
      const axis = norm(rot90(e));
      const proj = (pts: Vec2[]) => {
        let mn = Infinity,
          mx = -Infinity;
        for (const p of pts) {
          const d = dot(p, axis);
          mn = Math.min(mn, d);
          mx = Math.max(mx, d);
        }
        return { mn, mx };
      };
      const pa = proj(a),
        pb = proj(b);
      if (pa.mx < pb.mn - EPS || pb.mx < pa.mn - EPS) return false;
    }
  }
  return true;
}

export function furnitureCollides(a: Furniture, b: Furniture): boolean {
  if (a.id === b.id) return false;
  return polygonsOverlap(furnitureCorners(a), furnitureCorners(b));
}

/** Shortest distances from furniture AABB centre to the four sides of a room (or nearest edges). */
export function distancesToWalls(
  f: Furniture,
  verts: Vec2[],
): { left: number; right: number; top: number; bottom: number; nearest: number } {
  const corners = furnitureCorners(f);
  let nearest = Infinity;
  for (const c of corners) {
    for (let i = 0; i < verts.length; i++) {
      const { a, b } = edgeAt(verts, i);
      nearest = Math.min(nearest, projectOnSegment(c, a, b).dist);
    }
  }
  const box = polygonBounds(corners);
  const rb = polygonBounds(verts);
  return {
    left: box.min.x - rb.min.x,
    right: rb.max.x - box.max.x,
    top: box.min.y - rb.min.y,
    bottom: rb.max.y - box.max.y,
    nearest,
  };
}

export function clampFurnitureInRoom(f: Furniture, verts: Vec2[], padding = 2): Furniture {
  if (verts.length < 3) return f;
  const c = { x: f.x, y: f.y };
  if (pointInPolygon(c, verts)) return f;
  // pull towards polygon centroid
  const cx = verts.reduce((s, v) => s + v.x, 0) / verts.length;
  const cy = verts.reduce((s, v) => s + v.y, 0) / verts.length;
  return { ...f, x: c.x * 0.2 + cx * 0.8, y: c.y * 0.2 + cy * 0.8 + padding * 0 };
}

/** Find nearest wall across all rooms. */
export function nearestWall(
  p: Vec2,
  rooms: { id: string; vertices: Vec2[] }[],
  maxDist = 40,
): { roomId: string; edge: number; offset: number; point: Vec2; dist: number } | null {
  let best: { roomId: string; edge: number; offset: number; point: Vec2; dist: number } | null =
    null;
  for (const r of rooms) {
    for (let i = 0; i < r.vertices.length; i++) {
      const { a, b } = edgeAt(r.vertices, i);
      const pr = projectOnSegment(p, a, b);
      if (pr.dist <= maxDist && (!best || pr.dist < best.dist)) {
        best = {
          roomId: r.id,
          edge: i,
          offset: pr.t * dist(a, b),
          point: pr.point,
          dist: pr.dist,
        };
      }
    }
  }
  return best;
}

export function rectVertices(x: number, y: number, w: number, d: number): Vec2[] {
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + d },
    { x, y: y + d },
  ];
}

export function isAxisAlignedRect(verts: Vec2[]): boolean {
  if (verts.length !== 4) return false;
  for (let i = 0; i < 4; i++) {
    const { a, b } = edgeAt(verts, i);
    const horiz = Math.abs(a.y - b.y) < 0.5;
    const vert = Math.abs(a.x - b.x) < 0.5;
    if (!horiz && !vert) return false;
  }
  return Math.abs(polygonArea(verts)) > 1;
}

export function roomRectSize(verts: Vec2[]): { w: number; d: number } {
  const b = polygonBounds(verts);
  return { w: b.max.x - b.min.x, d: b.max.y - b.min.y };
}

/** Rebuild an axis-aligned rectangle from its min corner, keeping CCW order. */
export function setRoomRectSize(verts: Vec2[], w: number, d: number): Vec2[] {
  const b = polygonBounds(verts);
  const nw = Math.max(30, w);
  const nd = Math.max(30, d);
  return ensureCcw([
    { x: b.min.x, y: b.min.y },
    { x: b.min.x + nw, y: b.min.y },
    { x: b.min.x + nw, y: b.min.y + nd },
    { x: b.min.x, y: b.min.y + nd },
  ]);
}

export function clampOpeningsToWalls<T extends { edge: number; offset: number; width: number }>(
  verts: Vec2[],
  openings: T[],
): T[] {
  return openings.map((o) => {
    const L = edgeLength(verts, o.edge);
    const width = Math.min(o.width, Math.max(10, L - 4));
    const offset = Math.max(0, Math.min(o.offset, Math.max(0, L - width)));
    return { ...o, width, offset };
  });
}
