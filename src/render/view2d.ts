import { catalogById } from '../catalog/items';
import { itemLabel, t } from '../i18n';
import {
  dist,
  distancesToWalls,
  edgeAt,
  edgeLength,
  ensureCcw,
  furnitureCollides,
  furnitureCorners,
  isAxisAlignedRect,
  nearestWall,
  planBounds,
  pointInPolygon,
  polygonBounds,
  room_area_m2,
  setRoomRectSize,
  snapPoint,
} from '../model/geometry';
import { store } from '../model/store';
import {
  DEFAULT_DOOR,
  DEFAULT_HEIGHT,
  DEFAULT_WALL,
  DEFAULT_WINDOW,
  newId,
  type Furniture,
  type Opening,
  type Vec2,
} from '../model/types';

export type AppMode = 'look' | 'edit';

type Ptr = { id: number; x: number; y: number };

export class View2D {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  zoom = 1;
  originX = 0;
  originY = 0;
  mode: AppMode = 'look';
  draft: Vec2[] = [];
  measure: Vec2[] = [];
  colliding = false;
  lastMeasureCm = 0;
  private dpr = 1;
  private hasFitted = false;
  private pointers = new Map<number, Ptr>();
  private pinch: { dist: number; zoom: number; midW: Vec2 } | null = null;
  private drag:
    | { kind: 'pan'; lx: number; ly: number }
    | { kind: 'move'; id: string; dx: number; dy: number }
    | { kind: 'rotate'; id: string; startAng: number; startRot: number }
    | { kind: 'resize'; id: string; corner: number; start: Furniture }
    | { kind: 'opening'; roomId: string; id: string }
    | { kind: 'wall'; roomId: string; edge: number; verts: Vec2[]; moved: boolean }
    | { kind: 'vertex'; roomId: string; index: number }
    | null = null;
  private press: { x: number; y: number; t: number; moved: boolean } | null = null;
  private long_timer = 0;
  onLongPress: (world: Vec2) => void = () => undefined;
  onHint: (text: string) => void = () => undefined;
  onMeasureDone: (cm: number) => void = () => undefined;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    this.ctx = ctx;
    this.bind();
  }

  toScreen(p: Vec2): Vec2 {
    return { x: this.originX + p.x * this.zoom, y: this.originY - p.y * this.zoom };
  }
  toWorld(s: Vec2): Vec2 {
    return { x: (s.x - this.originX) / this.zoom, y: (this.originY - s.y) / this.zoom };
  }

  resize(): void {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.round(r.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * this.dpr));
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (!this.hasFitted && r.width > 40 && r.height > 40) {
      this.fit();
      return;
    }
    this.draw();
  }

  zoom_by(factor: number): void {
    const r = this.canvas.getBoundingClientRect();
    const mid = { x: r.width / 2, y: r.height / 2 };
    const w = this.toWorld(mid);
    this.zoom = Math.min(12, Math.max(0.08, this.zoom * factor));
    const s2 = this.toScreen(w);
    this.originX += mid.x - s2.x;
    this.originY += mid.y - s2.y;
    this.draw();
  }

  fit(): void {
    const r = this.canvas.getBoundingClientRect();
    const b = planBounds(store.plan.rooms, store.plan.furniture);
    const pad = 72;
    const w = Math.max(80, b.max.x - b.min.x);
    const h = Math.max(80, b.max.y - b.min.y);
    this.zoom = Math.max(0.08, Math.min((r.width - pad * 2) / w, (r.height - pad * 2) / h));
    const cx = (b.min.x + b.max.x) / 2;
    const cy = (b.min.y + b.max.y) / 2;
    this.originX = r.width / 2 - cx * this.zoom;
    this.originY = r.height / 2 + cy * this.zoom;
    this.hasFitted = r.width > 40 && r.height > 40;
    this.draw();
  }

  clearDraft(): void {
    this.draft = [];
    this.measure = [];
    this.draw();
  }

  private cssPoint(e: PointerEvent): Vec2 {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private bind(): void {
    const el = this.canvas;
    el.addEventListener('pointerdown', (e) => this.onDown(e));
    el.addEventListener('pointermove', (e) => this.onMove(e));
    el.addEventListener('pointerup', (e) => this.onUp(e));
    el.addEventListener('pointercancel', (e) => this.onUp(e));
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const s = this.cssPoint(e as unknown as PointerEvent);
        const w = this.toWorld(s);
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        this.zoom = Math.min(12, Math.max(0.08, this.zoom * factor));
        const s2 = this.toScreen(w);
        this.originX += s.x - s2.x;
        this.originY += s.y - s2.y;
        this.draw();
      },
      { passive: false },
    );
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private onDown(e: PointerEvent): void {
    if (e.button === 1 || e.button === 2) {
      e.preventDefault();
      this.canvas.setPointerCapture(e.pointerId);
      const s = this.cssPoint(e);
      this.drag = { kind: 'pan', lx: s.x, ly: s.y };
      this.pointers.set(e.pointerId, { id: e.pointerId, x: s.x, y: s.y });
      return;
    }
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    this.canvas.setPointerCapture(e.pointerId);
    const s = this.cssPoint(e);
    this.pointers.set(e.pointerId, { id: e.pointerId, x: s.x, y: s.y });
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      this.pinch = {
        dist: Math.hypot(a.x - b.x, a.y - b.y),
        zoom: this.zoom,
        midW: this.toWorld(mid),
      };
      this.drag = null;
      return;
    }
    const world = this.toWorld(s);
    this.press = { x: s.x, y: s.y, t: Date.now(), moved: false };
    window.clearTimeout(this.long_timer);
    this.long_timer = window.setTimeout(() => {
      if (!this.press || this.press.moved) return;
      this.onLongPress(this.toWorld({ x: this.press.x, y: this.press.y }));
    }, 480);
    if (this.mode === 'look' || (store.tool === 'select' && e.shiftKey)) {
      this.drag = { kind: 'pan', lx: s.x, ly: s.y };
      return;
    }
    const tool = store.tool;
    if (tool === 'select') {
      const opening = this.hit_opening(world);
      if (opening) {
        store.selectOpening(opening.roomId, opening.id);
        store.beginChange();
        this.drag = { kind: 'opening', roomId: opening.roomId, id: opening.id };
        return;
      }
      const vertex = this.hit_vertex(s);
      if (vertex) {
        store.selectRoom(vertex.roomId);
        store.beginChange();
        this.drag = { kind: 'vertex', roomId: vertex.roomId, index: vertex.index };
        return;
      }
      const handle = this.hitHandle(s);
      if (handle) {
        const f = store.plan.furniture.find((x) => x.id === handle.id);
        if (f) {
          store.beginChange();
          if (handle.kind === 'rotate') {
            this.drag = {
              kind: 'rotate',
              id: f.id,
              startAng: Math.atan2(world.y - f.y, world.x - f.x),
              startRot: f.rot,
            };
          } else {
            this.drag = { kind: 'resize', id: f.id, corner: handle.corner, start: { ...f } };
          }
        }
        return;
      }
      const f = this.hitFurniture(world);
      if (f) {
        store.selectFurniture(f.id);
        store.beginChange();
        this.drag = { kind: 'move', id: f.id, dx: world.x - f.x, dy: world.y - f.y };
        return;
      }
      const wall = nearestWall(world, store.plan.rooms, 18);
      if (wall) {
        store.selectRoom(wall.roomId, wall.edge);
        const room = store.plan.rooms.find((r) => r.id === wall.roomId);
        if (room && isAxisAlignedRect(room.vertices)) {
          this.drag = {
            kind: 'wall',
            roomId: room.id,
            edge: wall.edge,
            verts: room.vertices.map((v) => ({ ...v })),
            moved: false,
          };
        } else {
          this.drag = { kind: 'pan', lx: s.x, ly: s.y };
        }
        return;
      }
      const room = store.plan.rooms.find((r) => pointInPolygon(world, r.vertices));
      store.selectRoom(room?.id ?? null);
      this.drag = { kind: 'pan', lx: s.x, ly: s.y };
      return;
    }
    if (tool === 'rect' || tool === 'poly') {
      const p = store.settings.snap ? snapPoint(world) : world;
      this.draft.push(p);
      this.onHint(t(store.settings.lang, tool === 'rect' ? 'addRoomHint' : 'drawPolyHint'));
      this.draw();
      return;
    }
    if (tool === 'door' || tool === 'window') {
      this.placeOpening(world, tool);
      return;
    }
    if (tool === 'measure') {
      const p = store.settings.snap ? snapPoint(world) : world;
      if (this.measure.length >= 2) this.measure = [];
      this.measure.push(p);
      if (this.measure.length === 2) {
        this.lastMeasureCm = dist(this.measure[0], this.measure[1]);
        this.onMeasureDone(this.lastMeasureCm);
      }
      this.draw();
      return;
    }
    if (tool === 'delete') {
      const f = this.hitFurniture(world);
      if (f) {
        store.mutate((plan) => {
          plan.furniture = plan.furniture.filter((x) => x.id !== f.id);
        });
        store.selectFurniture(null);
        return;
      }
      const wall = nearestWall(world, store.plan.rooms, 16);
      if (wall) {
        const room = store.plan.rooms.find((r) => r.id === wall.roomId);
        const hit = room?.openings.find((o) => {
          if (o.edge !== wall.edge) return false;
          return wall.offset >= o.offset - 4 && wall.offset <= o.offset + o.width + 4;
        });
        if (hit && room) {
          store.mutate((plan) => {
            const r = plan.rooms.find((x) => x.id === room.id);
            if (r) r.openings = r.openings.filter((o) => o.id !== hit.id);
          });
          return;
        }
      }
    }
    this.drag = { kind: 'pan', lx: s.x, ly: s.y };
  }

  private onMove(e: PointerEvent): void {
    if (!this.pointers.has(e.pointerId)) return;
    const s = this.cssPoint(e);
    this.pointers.set(e.pointerId, { id: e.pointerId, x: s.x, y: s.y });
    if (this.press && Math.hypot(s.x - this.press.x, s.y - this.press.y) > 8) {
      this.press.moved = true;
      window.clearTimeout(this.long_timer);
    }
    if (this.pointers.size === 2 && this.pinch) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinch.dist > 4) {
        this.zoom = Math.min(12, Math.max(0.08, this.pinch.zoom * (d / this.pinch.dist)));
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const s2 = this.toScreen(this.pinch.midW);
        this.originX += mid.x - s2.x;
        this.originY += mid.y - s2.y;
        this.draw();
      }
      return;
    }
    if (!this.drag) return;
    const world = this.toWorld(s);
    if (this.drag.kind === 'pan') {
      const dx = s.x - this.drag.lx;
      const dy = s.y - this.drag.ly;
      this.originX += dx;
      this.originY += dy;
      this.drag.lx = s.x;
      this.drag.ly = s.y;
      this.draw();
      return;
    }
    if (this.drag.kind === 'move') {
      const { id, dx, dy } = this.drag;
      store.mutate((plan) => {
        const f = plan.furniture.find((x) => x.id === id);
        if (!f) return;
        let x = world.x - dx;
        let y = world.y - dy;
        if (store.settings.snap) {
          const sp = snapPoint({ x, y });
          x = sp.x;
          y = sp.y;
          const room = plan.rooms.find((r) => pointInPolygon({ x, y }, r.vertices));
          if (room) ({ x, y } = this.snapFlush({ ...f, x, y }, room.vertices));
        }
        f.x = x;
        f.y = y;
        this.colliding = plan.furniture.some((o) => furnitureCollides(f, o));
      }, false);
      return;
    }
    if (this.drag.kind === 'rotate') {
      const drag = this.drag;
      const f0 = store.plan.furniture.find((x) => x.id === drag.id);
      if (!f0) return;
      const ang = Math.atan2(world.y - f0.y, world.x - f0.x);
      let deg = drag.startRot + ((ang - drag.startAng) * 180) / Math.PI;
      if (store.settings.snap) deg = Math.round(deg / 15) * 15;
      store.mutate((plan) => {
        const f = plan.furniture.find((x) => x.id === f0.id);
        if (f) f.rot = deg;
      }, false);
      return;
    }
    if (this.drag.kind === 'opening') {
      const drag = this.drag;
      store.mutate((plan) => {
        const room = plan.rooms.find((r) => r.id === drag.roomId);
        const opening = room?.openings.find((o) => o.id === drag.id);
        if (!room || !opening) return;
        const wall = nearestWall(world, [room], 80);
        if (!wall || wall.edge !== opening.edge) return;
        const L = edgeLength(room.vertices, opening.edge);
        let offset = wall.offset - opening.width / 2;
        offset = Math.max(2, Math.min(L - opening.width - 2, offset));
        if (store.settings.snap) offset = Math.round(offset / 5) * 5;
        opening.offset = offset;
      }, false);
      return;
    }
    if (this.drag.kind === 'vertex') {
      const drag = this.drag;
      store.mutate((plan) => {
        const room = plan.rooms.find((r) => r.id === drag.roomId);
        if (!room) return;
        const p = store.settings.snap ? snapPoint(world) : world;
        room.vertices[drag.index] = p;
      }, false);
      return;
    }
    if (this.drag.kind === 'wall') {
      const drag = this.drag;
      if (!drag.moved) {
        if (
          Math.hypot(world.x - drag.verts[0].x, world.y - drag.verts[0].y) < 4 &&
          this.press &&
          !this.press.moved
        )
          return;
        store.beginChange();
        drag.moved = true;
      }
      store.mutate((plan) => {
        const room = plan.rooms.find((r) => r.id === drag.roomId);
        if (!room) return;
        const b = polygonBounds(drag.verts);
        const { a, b: end } = edgeAt(drag.verts, drag.edge);
        const horiz = Math.abs(a.y - end.y) < 0.5;
        let w = b.max.x - b.min.x;
        let d = b.max.y - b.min.y;
        const min_x = b.min.x;
        const min_y = b.min.y;
        if (horiz) {
          const top = Math.abs(a.y - b.max.y) < 1;
          if (top) d = Math.max(30, world.y - min_y);
          else {
            const next_d = Math.max(30, b.max.y - world.y);
            room.vertices = setRoomRectSize(
              [
                { x: min_x, y: b.max.y - next_d },
                { x: min_x + w, y: b.max.y - next_d },
                { x: min_x + w, y: b.max.y },
                { x: min_x, y: b.max.y },
              ],
              w,
              next_d,
            );
            return;
          }
        } else {
          const right = Math.abs(a.x - b.max.x) < 1;
          if (right) w = Math.max(30, world.x - min_x);
          else {
            const next_w = Math.max(30, b.max.x - world.x);
            room.vertices = setRoomRectSize(
              [
                { x: b.max.x - next_w, y: min_y },
                { x: b.max.x, y: min_y },
                { x: b.max.x, y: min_y + d },
                { x: b.max.x - next_w, y: min_y + d },
              ],
              next_w,
              d,
            );
            return;
          }
        }
        if (store.settings.snap) {
          w = Math.round(w / 5) * 5;
          d = Math.round(d / 5) * 5;
        }
        room.vertices = setRoomRectSize(
          [
            { x: min_x, y: min_y },
            { x: min_x + w, y: min_y },
            { x: min_x + w, y: min_y + d },
            { x: min_x, y: min_y + d },
          ],
          w,
          d,
        );
      }, false);
      return;
    }
    if (this.drag.kind === 'resize') {
      const start = this.drag.start;
      const local = this.worldToLocal(world, start);
      const hw = Math.max(10, Math.abs(local.x) * 2);
      const hd = Math.max(10, Math.abs(local.y) * 2);
      const w = store.settings.snap ? Math.max(10, Math.round(hw / 5) * 5) : hw;
      const d = store.settings.snap ? Math.max(10, Math.round(hd / 5) * 5) : hd;
      store.mutate((plan) => {
        const f = plan.furniture.find((x) => x.id === start.id);
        if (!f) return;
        f.w = w;
        f.d = d;
        this.colliding = plan.furniture.some((o) => furnitureCollides(f, o));
      }, false);
    }
  }

  private onUp(e: PointerEvent): void {
    window.clearTimeout(this.long_timer);
    this.press = null;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (this.pointers.size === 0) {
      if (
        this.drag?.kind === 'move' ||
        this.drag?.kind === 'rotate' ||
        this.drag?.kind === 'resize' ||
        this.drag?.kind === 'opening' ||
        this.drag?.kind === 'vertex' ||
        (this.drag?.kind === 'wall' && this.drag.moved)
      ) {
        store.commit();
      }
      this.drag = null;
    }
    try {
      this.canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
    if (store.tool === 'rect' && this.draft.length >= 2) {
      this.finishRect();
    }
  }

  tryClosePolygon(): boolean {
    if (store.tool !== 'poly' || this.draft.length < 3) return false;
    this.finishPoly();
    return true;
  }

  private finishRect(): void {
    const a = this.draft[0];
    const b = this.draft[this.draft.length - 1];
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    const w = Math.abs(b.x - a.x);
    const d = Math.abs(b.y - a.y);
    this.draft = [];
    if (w < 30 || d < 30) return;
    const n = store.plan.rooms.length + 1;
    store.mutate((plan) => {
      plan.rooms.push({
        id: newId('room'),
        name: `${t(store.settings.lang, 'roomSize')} ${n}`,
        height: DEFAULT_HEIGHT,
        wallThickness: DEFAULT_WALL,
        vertices: [
          { x, y },
          { x: x + w, y },
          { x: x + w, y: y + d },
          { x, y: y + d },
        ],
        openings: [],
        floorColor: '#c9c3b6',
        wallColor: '#efeae0',
      });
    });
    store.setTool('select');
    store.selectRoom(store.plan.rooms[store.plan.rooms.length - 1].id);
  }

  private finishPoly(): void {
    const verts = ensureCcw(this.draft.map((p) => ({ ...p })));
    this.draft = [];
    const n = store.plan.rooms.length + 1;
    store.mutate((plan) => {
      plan.rooms.push({
        id: newId('room'),
        name: `${t(store.settings.lang, 'roomSize')} ${n}`,
        height: DEFAULT_HEIGHT,
        wallThickness: DEFAULT_WALL,
        vertices: verts,
        openings: [],
        floorColor: '#c9c3b6',
        wallColor: '#efeae0',
      });
    });
    store.setTool('select');
    store.selectRoom(store.plan.rooms[store.plan.rooms.length - 1].id);
  }

  private placeOpening(world: Vec2, type: 'door' | 'window'): void {
    const wall = nearestWall(world, store.plan.rooms, 40);
    if (!wall) {
      this.onHint(t(store.settings.lang, 'placeOpeningHint'));
      return;
    }
    const def = type === 'door' ? DEFAULT_DOOR : DEFAULT_WINDOW;
    const room = store.plan.rooms.find((r) => r.id === wall.roomId);
    if (!room) return;
    const L = edgeLength(room.vertices, wall.edge);
    const width = Math.min(def.width, Math.max(40, L - 10));
    let offset = wall.offset - width / 2;
    offset = Math.max(2, Math.min(L - width - 2, offset));
    if (store.settings.snap) offset = Math.round(offset / 5) * 5;
    const opening: Opening = {
      id: newId(type),
      type,
      edge: wall.edge,
      offset,
      width,
      height: def.height,
      sill: def.sill,
    };
    store.mutate((plan) => {
      plan.rooms.find((r) => r.id === room.id)?.openings.push(opening);
    });
    store.setTool('select');
    store.selectRoom(room.id, wall.edge);
  }

  private snapFlush(f: Furniture, verts: Vec2[]): Vec2 {
    const d = distancesToWalls(f, verts);
    let { x, y } = f;
    const thr = 8;
    if (Math.abs(d.left) < thr && Math.abs(d.left) <= Math.abs(d.right)) x -= d.left;
    else if (Math.abs(d.right) < thr) x += d.right;
    if (Math.abs(d.top) < thr && Math.abs(d.top) <= Math.abs(d.bottom)) y -= d.top;
    else if (Math.abs(d.bottom) < thr) y += d.bottom;
    return { x, y };
  }

  private worldToLocal(p: Vec2, f: Furniture): Vec2 {
    const rad = (f.rot * Math.PI) / 180;
    const dx = p.x - f.x;
    const dy = p.y - f.y;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    return { x: dx * c + dy * s, y: -dx * s + dy * c };
  }

  private hitFurniture(p: Vec2): Furniture | null {
    const list = store.plan.furniture;
    for (let i = list.length - 1; i >= 0; i--) {
      if (pointInPolygon(p, furnitureCorners(list[i]))) return list[i];
    }
    return null;
  }

  private hitHandle(s: Vec2): { id: string; kind: 'rotate' | 'resize'; corner: number } | null {
    const f = store.selectedFurniture;
    if (!f || this.mode !== 'edit') return null;
    const corners = furnitureCorners(f);
    const rot = this.rotateHandlePos(f, corners);
    if (dist(s, this.toScreen(rot)) <= 22) return { id: f.id, kind: 'rotate', corner: -1 };
    for (let i = 0; i < corners.length; i++) {
      if (dist(s, this.toScreen(corners[i])) <= 20) return { id: f.id, kind: 'resize', corner: i };
    }
    return null;
  }

  private hit_vertex(s: Vec2): { roomId: string; index: number } | null {
    const room = store.selectedRoom;
    if (!room || this.mode !== 'edit') return null;
    for (let i = 0; i < room.vertices.length; i++) {
      if (dist(s, this.toScreen(room.vertices[i])) <= 18) return { roomId: room.id, index: i };
    }
    return null;
  }

  private hit_opening(world: Vec2): { roomId: string; id: string } | null {
    const wall = nearestWall(world, store.plan.rooms, 16);
    if (!wall) return null;
    const room = store.plan.rooms.find((r) => r.id === wall.roomId);
    const opening = room?.openings.find(
      (o) =>
        o.edge === wall.edge &&
        wall.offset >= o.offset - 4 &&
        wall.offset <= o.offset + o.width + 4,
    );
    return opening && room ? { roomId: room.id, id: opening.id } : null;
  }

  private rotateHandlePos(f: Furniture, corners: Vec2[]): Vec2 {
    const mid = { x: (corners[0].x + corners[1].x) / 2, y: (corners[0].y + corners[1].y) / 2 };
    const dirx = mid.x - f.x;
    const diry = mid.y - f.y;
    const L = Math.hypot(dirx, diry) || 1;
    return { x: mid.x + (dirx / L) * 24, y: mid.y + (diry / L) * 24 };
  }

  draw(): void {
    const ctx = this.ctx;
    const r = this.canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, r.width, r.height);
    ctx.fillStyle = '#efeae2';
    ctx.fillRect(0, 0, r.width, r.height);
    if (store.settings.showGrid) this.drawGrid(r.width, r.height);
    const drawnWalls = new Set<string>();
    for (const room of store.plan.rooms) this.drawRoom(room, drawnWalls);
    this.drawDraft();
    for (const f of store.plan.furniture) this.drawFurniture(f);
    const sel = store.selectedFurniture;
    if (sel && store.settings.showDims) this.drawDistances(sel);
    if (this.measure.length) this.drawMeasure();
  }

  exportPng(): HTMLCanvasElement {
    const src = this.canvas;
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    const c = out.getContext('2d');
    if (c) c.drawImage(src, 0, 0);
    return out;
  }

  exportPngFitted(px = 2000): HTMLCanvasElement {
    const b = planBounds(store.plan.rooms, store.plan.furniture);
    const pad = 80;
    const w = Math.max(80, b.max.x - b.min.x);
    const h = Math.max(80, b.max.y - b.min.y);
    const zoom = Math.min((px - pad * 2) / w, (px * (h / w) + pad * 2 - pad * 2) / h);
    const width = Math.round(w * zoom + pad * 2);
    const height = Math.round(h * zoom + pad * 2);
    const saved = { zoom: this.zoom, originX: this.originX, originY: this.originY, dpr: this.dpr };
    const out = document.createElement('canvas');
    out.width = width * 2;
    out.height = height * 2;
    const ctx = out.getContext('2d');
    if (!ctx) return out;
    const oldCtx = this.ctx;
    (this as unknown as { ctx: CanvasRenderingContext2D }).ctx = ctx;
    this.dpr = 2;
    this.zoom = zoom;
    const cx = (b.min.x + b.max.x) / 2;
    const cy = (b.min.y + b.max.y) / 2;
    this.originX = width / 2 - cx * zoom;
    this.originY = height / 2 + cy * zoom;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    const fake = { width, height } as DOMRect;
    void fake;
    ctx.fillStyle = '#f7f4ee';
    ctx.fillRect(0, 0, width, height);
    if (store.settings.showGrid) this.drawGrid(width, height);
    const drawnWalls = new Set<string>();
    for (const room of store.plan.rooms) this.drawRoom(room, drawnWalls);
    for (const f of store.plan.furniture) this.drawFurniture(f);
    (this as unknown as { ctx: CanvasRenderingContext2D }).ctx = oldCtx;
    this.zoom = saved.zoom;
    this.originX = saved.originX;
    this.originY = saved.originY;
    this.dpr = saved.dpr;
    return out;
  }

  private drawGrid(w: number, h: number): void {
    const ctx = this.ctx;
    const tl = this.toWorld({ x: 0, y: 0 });
    const br = this.toWorld({ x: w, y: h });
    const minX = Math.min(tl.x, br.x);
    const maxX = Math.max(tl.x, br.x);
    const minY = Math.min(tl.y, br.y);
    const maxY = Math.max(tl.y, br.y);
    const step = this.zoom < 0.4 ? 50 : 10;
    ctx.lineWidth = 1;
    for (let x = Math.floor(minX / step) * step; x <= maxX; x += step) {
      const s = this.toScreen({ x, y: 0 });
      ctx.strokeStyle = x % 100 === 0 ? 'rgba(60,50,40,0.12)' : 'rgba(60,50,40,0.05)';
      ctx.beginPath();
      ctx.moveTo(s.x, 0);
      ctx.lineTo(s.x, h);
      ctx.stroke();
    }
    for (let y = Math.floor(minY / step) * step; y <= maxY; y += step) {
      const s = this.toScreen({ x: 0, y });
      ctx.strokeStyle = y % 100 === 0 ? 'rgba(60,50,40,0.12)' : 'rgba(60,50,40,0.05)';
      ctx.beginPath();
      ctx.moveTo(0, s.y);
      ctx.lineTo(w, s.y);
      ctx.stroke();
    }
  }

  private drawRoom(room: (typeof store.plan.rooms)[number], drawnWalls?: Set<string>): void {
    const ctx = this.ctx;
    const pts = room.vertices.map((v) => this.toScreen(v));
    if (pts.length < 3) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = room.floorColor;
    ctx.fill();
    this.draw_floor_pattern(room, pts);
    const selected = store.selectedRoomId === room.id;
    for (let i = 0; i < room.vertices.length; i++) {
      const { a, b } = edgeAt(room.vertices, i);
      const wallKey = [a, b]
        .map((p) => `${Math.round(p.x)}:${Math.round(p.y)}`)
        .sort()
        .join('|');
      if (drawnWalls?.has(wallKey)) continue;
      drawnWalls?.add(wallKey);
      const L = dist(a, b) || 1;
      const openings = room.openings
        .filter((o) => o.edge === i)
        .sort((x, y) => x.offset - y.offset);
      const segs: { a: Vec2; b: Vec2 }[] = [];
      let cursor = 0;
      const dir = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
      const along = (t: number): Vec2 => ({ x: a.x + dir.x * t, y: a.y + dir.y * t });
      for (const o of openings) {
        const s = Math.max(0, Math.min(L, o.offset));
        const e = Math.max(0, Math.min(L, o.offset + o.width));
        if (s > cursor + 0.5) segs.push({ a: along(cursor), b: along(s) });
        this.drawOpening(o, along(s), along(e), room.vertices);
        cursor = e;
      }
      if (cursor < L - 0.5) segs.push({ a: along(cursor), b: along(L) });
      ctx.lineCap = 'butt';
      ctx.lineJoin = 'miter';
      ctx.strokeStyle = selected && store.selectedEdge?.edge === i ? '#0f6e6b' : '#2c2a26';
      ctx.lineWidth = Math.max(4, (room.wallThickness * this.zoom) / 4);
      for (const seg of segs) {
        const sa = this.toScreen(seg.a);
        const sb = this.toScreen(seg.b);
        ctx.beginPath();
        ctx.moveTo(sa.x, sa.y);
        ctx.lineTo(sb.x, sb.y);
        ctx.stroke();
      }
      if (store.settings.showDims) {
        const mid = along(L / 2);
        const n = { x: -dir.y, y: dir.x };
        const label = this.toScreen({ x: mid.x + n.x * 16, y: mid.y + n.y * 16 });
        const view = this.canvas.getBoundingClientRect();
        label.x = Math.min(view.width - 28, Math.max(28, label.x));
        label.y = Math.min(view.height - 12, Math.max(12, label.y));
        this.label(label, `${Math.round(L)} cm`, 11);
      }
    }
    const c = room.vertices.reduce((s, v) => ({ x: s.x + v.x, y: s.y + v.y }), { x: 0, y: 0 });
    const n = room.vertices.length;
    const area = room_area_m2(room.vertices);
    const center = this.toScreen({ x: c.x / n, y: c.y / n });
    this.label(center, room.name, 12, 'rgba(255,255,255,0.94)', '#1c1915');
    this.label(
      { x: center.x, y: center.y + 16 },
      `${area.toFixed(1)} m²`,
      11,
      'rgba(255,255,255,0.86)',
      '#1c1915',
    );
    if (selected && this.mode === 'edit') {
      for (const v of room.vertices) {
        const p = this.toScreen(v);
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = '#0f6e6b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  private draw_floor_pattern(room: (typeof store.plan.rooms)[number], pts: Vec2[]): void {
    const mat = room.floorMaterial;
    if (!mat || mat === 'farbe' || mat === 'teppich' || mat === 'beton') return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.clip();
    const b = polygonBounds(room.vertices);
    ctx.strokeStyle = mat === 'fliesen' ? 'rgba(80,90,100,0.28)' : 'rgba(90,60,30,0.18)';
    ctx.lineWidth = 1;
    const step = mat === 'fliesen' ? 40 : 18;
    if (mat === 'fliesen') {
      for (let x = Math.floor(b.min.x / step) * step; x <= b.max.x; x += step) {
        const a = this.toScreen({ x, y: b.min.y });
        const c = this.toScreen({ x, y: b.max.y });
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(c.x, c.y);
        ctx.stroke();
      }
    }
    for (let y = Math.floor(b.min.y / step) * step; y <= b.max.y; y += step) {
      const a = this.toScreen({ x: b.min.x, y });
      const c = this.toScreen({ x: b.max.x, y });
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(c.x, c.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private door_swing(o: Opening, a: Vec2, b: Vec2, verts: Vec2[]): 1 | -1 {
    if (o.swing === 1 || o.swing === -1) return o.swing;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const left = { x: mid.x - (dy / len) * 24, y: mid.y + (dx / len) * 24 };
    return pointInPolygon(left, verts) ? 1 : -1;
  }

  private drawOpening(o: Opening, a: Vec2, b: Vec2, verts: Vec2[]): void {
    const ctx = this.ctx;
    const sa = this.toScreen(a);
    const sb = this.toScreen(b);
    const dx = sb.x - sa.x;
    const dy = sb.y - sa.y;
    const L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L;
    const ny = dx / L;
    const selected = store.selectedOpeningId === o.id;
    if (o.type === 'door') {
      const swing = this.door_swing(o, a, b, verts);
      const hinge = swing === 1 ? sa : sb;
      const leaf = swing === 1 ? sb : sa;
      ctx.strokeStyle = selected ? '#0f6e6b' : '#2f7d57';
      ctx.lineWidth = selected ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(sa.x, sa.y);
      ctx.lineTo(sb.x, sb.y);
      ctx.stroke();
      const ang = Math.atan2(leaf.y - hinge.y, leaf.x - hinge.x);
      const start = swing === 1 ? ang - Math.PI / 2 : ang;
      const end = swing === 1 ? ang : ang + Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(hinge.x, hinge.y);
      ctx.arc(hinge.x, hinge.y, L, start, end, false);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#7eb6e8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sa.x + nx * 3, sa.y + ny * 3);
      ctx.lineTo(sb.x + nx * 3, sb.y + ny * 3);
      ctx.moveTo(sa.x - nx * 3, sa.y - ny * 3);
      ctx.lineTo(sb.x - nx * 3, sb.y - ny * 3);
      ctx.stroke();
    }
  }

  private drawFurniture(f: Furniture): void {
    const ctx = this.ctx;
    const corners = furnitureCorners(f);
    const pts = corners.map((c) => this.toScreen(c));
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    const sel = store.selectedFurnitureId === f.id;
    const collide = this.colliding && sel;
    ctx.fillStyle = f.color;
    ctx.globalAlpha = 0.92;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = sel ? 2.5 : 1;
    ctx.strokeStyle = collide ? '#e24a4a' : sel ? '#0f6e6b' : 'rgba(40,32,24,0.55)';
    ctx.stroke();
    this.draw_glyph(f, pts);
    const lang = store.settings.lang;
    const name = f.name || itemLabel(lang, f.catalogId) || catalogById(f.catalogId)?.id || '';
    if (this.zoom * Math.min(f.w, f.d) > 36) {
      this.label(this.toScreen({ x: f.x, y: f.y }), name, 10, 'rgba(255,255,255,0.78)', '#1c1915');
    }
    if (sel && this.mode === 'edit') {
      for (const p of pts) {
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = '#2a6fbf';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      const rh = this.toScreen(this.rotateHandlePos(f, corners));
      const mid = this.toScreen({
        x: (corners[0].x + corners[1].x) / 2,
        y: (corners[0].y + corners[1].y) / 2,
      });
      ctx.strokeStyle = '#0f6e6b';
      ctx.beginPath();
      ctx.moveTo(mid.x, mid.y);
      ctx.lineTo(rh.x, rh.y);
      ctx.stroke();
      ctx.fillStyle = '#0f6e6b';
      ctx.beginPath();
      ctx.arc(rh.x, rh.y, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawDistances(f: Furniture): void {
    const room = store.plan.rooms.find((r) => pointInPolygon({ x: f.x, y: f.y }, r.vertices));
    if (!room) return;
    const d = distancesToWalls(f, room.vertices);
    const box = furnitureCorners(f);
    const xs = box.map((p) => p.x);
    const ys = box.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const midY = (minY + maxY) / 2;
    const midX = (minX + maxX) / 2;
    const rb = {
      min: {
        x: Math.min(...room.vertices.map((v) => v.x)),
        y: Math.min(...room.vertices.map((v) => v.y)),
      },
      max: {
        x: Math.max(...room.vertices.map((v) => v.x)),
        y: Math.max(...room.vertices.map((v) => v.y)),
      },
    };
    this.dimLine({ x: rb.min.x, y: midY }, { x: minX, y: midY }, d.left);
    this.dimLine({ x: maxX, y: midY }, { x: rb.max.x, y: midY }, d.right);
    this.dimLine({ x: midX, y: rb.min.y }, { x: midX, y: minY }, d.top);
    this.dimLine({ x: midX, y: maxY }, { x: midX, y: rb.max.y }, d.bottom);
  }

  private dimLine(a: Vec2, b: Vec2, value: number): void {
    if (value < 1) return;
    const ctx = this.ctx;
    const sa = this.toScreen(a);
    const sb = this.toScreen(b);
    ctx.strokeStyle = 'rgba(255,210,80,0.85)';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sa.x, sa.y);
    ctx.lineTo(sb.x, sb.y);
    ctx.stroke();
    ctx.setLineDash([]);
    this.label(
      { x: (sa.x + sb.x) / 2, y: (sa.y + sb.y) / 2 },
      `${Math.round(value)} cm`,
      10,
      'rgba(40,30,0,0.75)',
    );
  }

  private drawDraft(): void {
    if (!this.draft.length) return;
    const ctx = this.ctx;
    const pts = this.draft.map((p) => this.toScreen(p));
    ctx.strokeStyle = '#7cbcff';
    ctx.fillStyle = 'rgba(124,188,255,0.15)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    if (store.tool === 'rect' && this.draft.length >= 2) ctx.closePath();
    ctx.stroke();
    if (store.tool === 'rect' && this.draft.length >= 2) ctx.fill();
    ctx.setLineDash([]);
    for (const p of pts) {
      ctx.fillStyle = '#7cbcff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (store.tool === 'rect' && this.draft.length >= 2) {
      const a = this.draft[0];
      const b = this.draft[this.draft.length - 1];
      const w = Math.abs(b.x - a.x);
      const d = Math.abs(b.y - a.y);
      this.label(
        this.toScreen({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }),
        `${Math.round(w)} × ${Math.round(d)} cm`,
      );
    }
  }

  private drawMeasure(): void {
    const pts = this.measure.map((p) => this.toScreen(p));
    const ctx = this.ctx;
    ctx.fillStyle = '#ffd250';
    for (const p of pts) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (pts.length === 2) {
      ctx.strokeStyle = '#ffd250';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.stroke();
      const cm = dist(this.measure[0], this.measure[1]);
      this.label(
        { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 - 12 },
        `${Math.round(cm)} cm`,
        13,
        'rgba(40,30,0,0.8)',
      );
    }
  }

  private draw_glyph(f: Furniture, pts: Vec2[]): void {
    const kind = catalogById(f.catalogId)?.kind;
    if (!kind || this.zoom * Math.min(f.w, f.d) < 18) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.clip();
    ctx.strokeStyle = 'rgba(30,24,18,0.45)';
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.2;
    const c = this.toScreen({ x: f.x, y: f.y });
    const rad = (-f.rot * Math.PI) / 180;
    ctx.translate(c.x, c.y);
    ctx.rotate(rad);
    const w = f.w * this.zoom;
    const d = f.d * this.zoom;
    if (kind === 'bed') {
      ctx.strokeRect(-w * 0.38, -d * 0.42, w * 0.32, d * 0.16);
      ctx.strokeRect(w * 0.06, -d * 0.42, w * 0.32, d * 0.16);
    } else if (kind === 'sofa' || kind === 'armchair') {
      ctx.strokeRect(-w * 0.46, -d * 0.46, w * 0.92, d * 0.22);
    } else if (kind === 'table' || kind === 'desk') {
      ctx.strokeRect(-w * 0.42, -d * 0.38, w * 0.84, d * 0.76);
    } else if (kind === 'toilet') {
      ctx.beginPath();
      ctx.ellipse(0, d * 0.08, w * 0.28, d * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (kind === 'bathtub' || kind === 'shower' || kind === 'basin' || kind === 'sink') {
      ctx.strokeRect(-w * 0.36, -d * 0.32, w * 0.72, d * 0.64);
    } else if (kind === 'plant') {
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(w, d) * 0.28, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private label(p: Vec2, text: string, size = 11, bg = 'rgba(28,25,21,0.72)', fg = '#fff'): void {
    const ctx = this.ctx;
    ctx.font = `600 ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 8;
    ctx.fillStyle = bg;
    ctx.beginPath();
    const rx = p.x - w / 2,
      ry = p.y - size * 0.7,
      rw = w,
      rh = size * 1.4;
    if (typeof ctx.roundRect === 'function') ctx.roundRect(rx, ry, rw, rh, 4);
    else ctx.rect(rx, ry, rw, rh);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.fillText(text, p.x, p.y);
  }
}

export function scalePlan(factor: number): void {
  if (!Number.isFinite(factor) || factor <= 0) return;
  store.mutate((plan) => {
    for (const r of plan.rooms) {
      r.vertices = r.vertices.map((v) => ({ x: v.x * factor, y: v.y * factor }));
      r.height *= factor;
      r.wallThickness *= factor;
      for (const o of r.openings) {
        o.offset *= factor;
        o.width *= factor;
        o.height *= factor;
        o.sill *= factor;
      }
    }
    for (const f of plan.furniture) {
      f.x *= factor;
      f.y *= factor;
      f.w *= factor;
      f.d *= factor;
      f.h *= factor;
    }
  });
}

/** Keep import used in types for openings along walls. */
export function openingAt(roomVerts: Vec2[], o: Opening): { a: Vec2; b: Vec2 } {
  const { a, b } = edgeAt(roomVerts, o.edge);
  const L = dist(a, b) || 1;
  const dir = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
  return {
    a: { x: a.x + dir.x * o.offset, y: a.y + dir.y * o.offset },
    b: { x: a.x + dir.x * (o.offset + o.width), y: a.y + dir.y * (o.offset + o.width) },
  };
}
