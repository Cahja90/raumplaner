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
  private fit_w = 0;
  private fit_h = 0;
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
    const stage_changed =
      this.hasFitted && (Math.abs(r.width - this.fit_w) > 24 || Math.abs(r.height - this.fit_h) > 36);
    if ((!this.hasFitted || stage_changed) && r.width > 40 && r.height > 40) {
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
    const short = r.height < 340;
    const pad_x = r.width < 380 ? (short ? 52 : 72) : r.width < 520 ? (short ? 52 : 80) : 64;
    const pad_y = short ? 26 : r.width < 520 ? 50 : 56;
    const w = Math.max(80, b.max.x - b.min.x);
    const h = Math.max(80, b.max.y - b.min.y);
    this.zoom = Math.max(0.08, Math.min((r.width - pad_x * 2) / w, (r.height - pad_y * 2) / h));
    const cx = (b.min.x + b.max.x) / 2;
    const cy = (b.min.y + b.max.y) / 2;
    this.originX = r.width / 2 - cx * this.zoom;
    this.originY = r.height / 2 + cy * this.zoom;
    this.hasFitted = r.width > 40 && r.height > 40;
    this.fit_w = r.width;
    this.fit_h = r.height;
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
    ctx.fillStyle = this.stage_color();
    ctx.fillRect(0, 0, r.width, r.height);
    if (store.settings.showGrid) this.drawGrid(r.width, r.height);
    const drawnWalls = new Set<string>();
    for (const room of store.plan.rooms) this.drawRoom(room, drawnWalls);
    this.drawDraft();
    for (const f of store.plan.furniture) this.drawFurniture(f);
    this.draw_room_labels();
    const view = this.canvas.getBoundingClientRect();
    if (store.settings.showDims && view.height >= 360 && this.zoom >= 0.28) this.draw_wall_dims(view);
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
    this.draw_room_labels();
    if (store.settings.showDims) this.draw_wall_dims({ width, height });
    (this as unknown as { ctx: CanvasRenderingContext2D }).ctx = oldCtx;
    this.zoom = saved.zoom;
    this.originX = saved.originX;
    this.originY = saved.originY;
    this.dpr = saved.dpr;
    return out;
  }

  private stage_color(): string {
    return document.documentElement.dataset.theme === 'dark' ? '#141311' : '#efeae3';
  }

  private drawGrid(w: number, h: number): void {
    const ctx = this.ctx;
    const dark = document.documentElement.dataset.theme === 'dark';
    const tl = this.toWorld({ x: 0, y: 0 });
    const br = this.toWorld({ x: w, y: h });
    const minX = Math.min(tl.x, br.x);
    const maxX = Math.max(tl.x, br.x);
    const minY = Math.min(tl.y, br.y);
    const maxY = Math.max(tl.y, br.y);
    //ruhiges punktraster statt karopapier
    const step = this.zoom < 0.55 ? 50 : 25;
    const major = dark ? 'rgba(255,255,255,0.16)' : 'rgba(78,64,48,0.16)';
    const minor = dark ? 'rgba(255,255,255,0.08)' : 'rgba(78,64,48,0.08)';
    for (let x = Math.floor(minX / step) * step; x <= maxX; x += step) {
      for (let y = Math.floor(minY / step) * step; y <= maxY; y += step) {
        const s = this.toScreen({ x, y });
        const is_major = x % 100 === 0 && y % 100 === 0;
        ctx.fillStyle = is_major ? major : minor;
        ctx.beginPath();
        ctx.arc(s.x, s.y, is_major ? 1.15 : 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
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
    ctx.save();
    ctx.shadowColor = 'rgba(40, 30, 20, 0.16)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = room.floorColor;
    ctx.fill();
    ctx.restore();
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
      ctx.lineJoin = 'round';
      ctx.strokeStyle = selected && store.selectedEdge?.edge === i ? '#1b6b66' : '#3a342e';
      ctx.lineWidth = Math.max(6, room.wallThickness * this.zoom * 0.42);
      ctx.lineCap = 'butt';
      for (const seg of segs) {
        const sa = this.toScreen(seg.a);
        const sb = this.toScreen(seg.b);
        ctx.beginPath();
        ctx.moveTo(sa.x, sa.y);
        ctx.lineTo(sb.x, sb.y);
        ctx.stroke();
      }
    }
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

  private draw_room_labels(): void {
    for (const room of store.plan.rooms) {
      const area = room_area_m2(room.vertices);
      const text = `${room.name}  ·  ${area.toFixed(1)} m²`;
      this.label(this.room_label_pos(room, text), text, 12, 'rgba(255,252,248,0.94)', '#1c1915');
    }
  }

  private room_label_pos(room: (typeof store.plan.rooms)[number], text: string): Vec2 {
    const c = room.vertices.reduce((s, v) => ({ x: s.x + v.x, y: s.y + v.y }), { x: 0, y: 0 });
    const n = room.vertices.length || 1;
    const origin = { x: c.x / n, y: c.y / n };
    this.ctx.font = '650 12px Inter, system-ui, sans-serif';
    const tw = this.ctx.measureText(text).width + 12;
    const th = 20;
    const furniture_boxes = store.plan.furniture
      .filter((f) => pointInPolygon({ x: f.x, y: f.y }, room.vertices))
      .map((f) => {
        const pts = furnitureCorners(f).map((p) => this.toScreen(p));
        const xs = pts.map((p) => p.x);
        const ys = pts.map((p) => p.y);
        return {
          x: Math.min(...xs) - 4,
          y: Math.min(...ys) - 4,
          w: Math.max(...xs) - Math.min(...xs) + 8,
          h: Math.max(...ys) - Math.min(...ys) + 8,
        };
      });
    const offsets = [
      { x: 0, y: 0 },
      { x: 0, y: -36 },
      { x: 0, y: 36 },
      { x: -48, y: 0 },
      { x: 48, y: 0 },
      { x: -40, y: -28 },
      { x: 40, y: -28 },
      { x: -40, y: 28 },
      { x: 40, y: 28 },
    ];
    let best = this.toScreen(origin);
    let best_score = Infinity;
    for (const off of offsets) {
      const p = { x: this.toScreen(origin).x + off.x, y: this.toScreen(origin).y + off.y };
      const world = this.toWorld(p);
      if (!pointInPolygon(world, room.vertices)) continue;
      const box = { x: p.x - tw / 2, y: p.y - th / 2, w: tw, h: th };
      const hits = furniture_boxes.filter((f) => this.boxes_overlap(box, f)).length;
      const score = hits * 40 + Math.hypot(off.x, off.y) * 0.15;
      if (score < best_score) {
        best_score = score;
        best = p;
      }
      if (hits === 0 && off.x === 0 && off.y === 0) return p;
    }
    return best;
  }

  private draw_wall_dims(view: { width: number; height: number } = this.canvas.getBoundingClientRect()): void {
    const drawn = new Set<string>();
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    for (const room of store.plan.rooms) {
      const c = room.vertices.reduce((s, v) => ({ x: s.x + v.x, y: s.y + v.y }), { x: 0, y: 0 });
      const n = room.vertices.length || 1;
      const area = room_area_m2(room.vertices);
      const center = this.toScreen({ x: c.x / n, y: c.y / n });
      const text = `${room.name}  ·  ${area.toFixed(1)} m²`;
      this.ctx.font = '650 12px Inter, system-ui, sans-serif';
      const tw = this.ctx.measureText(text).width + 10;
      placed.push({ x: center.x - tw / 2, y: center.y - 10, w: tw, h: 20 });
    }
    const furniture_boxes = store.plan.furniture.map((f) => {
      const pts = furnitureCorners(f).map((p) => this.toScreen(p));
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      return {
        x: Math.min(...xs) - 6,
        y: Math.min(...ys) - 6,
        w: Math.max(...xs) - Math.min(...xs) + 12,
        h: Math.max(...ys) - Math.min(...ys) + 12,
      };
    });
    for (const room of store.plan.rooms) {
      for (let i = 0; i < room.vertices.length; i++) {
        const { a, b } = edgeAt(room.vertices, i);
        const wall_key = [a, b]
          .map((p) => `${Math.round(p.x)}:${Math.round(p.y)}`)
          .sort()
          .join('|');
        if (drawn.has(wall_key)) continue;
        drawn.add(wall_key);
        const len = dist(a, b) || 1;
        const dir = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
        const n = { x: -dir.y, y: dir.x };
        const text = `${Math.round(len)} cm`;
        this.ctx.font = '650 11px Inter, system-ui, sans-serif';
        const tw = this.ctx.measureText(text).width + 14;
        const th = 18;
        const inside_any = (p: Vec2) =>
          store.plan.rooms.some((r) => pointInPolygon(p, r.vertices) || this.near_wall(p, r.vertices, 8));
        const host_room = (p: Vec2) => store.plan.rooms.find((r) => pointInPolygon(p, r.vertices));
        const samples = [0.5, 0.34, 0.66, 0.22, 0.78, 0.14, 0.86];
        let best: { p: Vec2; score: number; outside: boolean; a: Vec2; b: Vec2 } | null = null;
        const gap_out = room.wallThickness / 2 + 30 / this.zoom;
        const gap_in = room.wallThickness / 2 + 28 / this.zoom;
        for (const t of samples) {
          const along = { x: a.x + dir.x * len * t, y: a.y + dir.y * len * t };
          for (const sign of [1, -1]) {
            const world_out = { x: along.x + n.x * sign * gap_out, y: along.y + n.y * sign * gap_out };
            const outside = !inside_any(world_out);
            const world = outside
              ? world_out
              : { x: along.x + n.x * sign * gap_in, y: along.y + n.y * sign * gap_in };
            const host = outside ? null : host_room(world);
            if (!outside && !host) continue;
            let label = this.toScreen(world);
            let box = { x: label.x - tw / 2 - 3, y: label.y - th / 2 - 3, w: tw + 6, h: th + 6 };
            const off =
              box.x < 2 || box.y < 2 || box.x + box.w > view.width - 2 || box.y + box.h > view.height - 2;
            if (off && outside) {
              //knappe raender etwas nach innen ziehen
              const nx = Math.min(view.width - tw / 2 - 4, Math.max(tw / 2 + 4, label.x));
              const ny = Math.min(view.height - th / 2 - 4, Math.max(th / 2 + 4, label.y));
              if (Math.hypot(nx - label.x, ny - label.y) > 16) continue;
              label = { x: nx, y: ny };
              box = { x: label.x - tw / 2 - 3, y: label.y - th / 2 - 3, w: tw + 6, h: th + 6 };
              if (box.x < 2 || box.y < 2 || box.x + box.w > view.width - 2 || box.y + box.h > view.height - 2) {
                continue;
              }
            } else if (off) continue;
            const hit_furn = !outside && furniture_boxes.some((f) => this.boxes_overlap(box, f));
            const hit_label = placed.some((f) => this.boxes_overlap(box, f));
            const hit_open = this.near_opening(world, 42);
            if (hit_label || hit_furn || (!outside && hit_open)) continue;
            const room_bonus = host ? -Math.min(8, room_area_m2(host.vertices)) : 0;
            const score = (outside ? 0 : 48) + (hit_open ? 18 : 0) + Math.abs(t - 0.5) * 12 + room_bonus;
            if (!best || score < best.score) best = { p: label, score, outside, a, b };
          }
        }
        if (!best) {
          for (const t of [0.5, 0.32, 0.68, 0.2, 0.8]) {
            const along = { x: a.x + dir.x * len * t, y: a.y + dir.y * len * t };
            for (const sign of [1, -1]) {
              const world = { x: along.x + n.x * sign * gap_in, y: along.y + n.y * sign * gap_in };
              if (!host_room(world)) continue;
              const label = this.toScreen(world);
              const box = { x: label.x - tw / 2 - 3, y: label.y - th / 2 - 3, w: tw + 6, h: th + 6 };
              if (box.x < 2 || box.y < 2 || box.x + box.w > view.width - 2 || box.y + box.h > view.height - 2) {
                continue;
              }
              if (furniture_boxes.some((f) => this.boxes_overlap(box, f))) continue;
              if (placed.some((f) => this.boxes_overlap(box, f))) continue;
              best = { p: label, score: 60, outside: false, a, b };
              break;
            }
            if (best) break;
          }
        }
        if (!best || best.score >= 70) continue;
        if (best.outside) this.draw_dim_line(best.a, best.b, best.p);
        this.label(best.p, text, 11, 'rgba(255,252,248,0.96)', '#3d3832');
        placed.push({ x: best.p.x - tw / 2 - 3, y: best.p.y - th / 2 - 3, w: tw + 6, h: th + 6 });
      }
    }
  }

  private near_wall(p: Vec2, verts: Vec2[], margin: number): boolean {
    for (let i = 0; i < verts.length; i++) {
      const { a, b } = edgeAt(verts, i);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
      const qx = a.x + dx * t;
      const qy = a.y + dy * t;
      if (Math.hypot(p.x - qx, p.y - qy) <= margin) return true;
    }
    return false;
  }

  private boxes_overlap(
    a: { x: number; y: number; w: number; h: number },
    b: { x: number; y: number; w: number; h: number },
  ): boolean {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  private near_opening(p: Vec2, margin: number): boolean {
    for (const room of store.plan.rooms) {
      for (const o of room.openings) {
        const { a, b } = edgeAt(room.vertices, o.edge);
        const len = dist(a, b) || 1;
        const dir = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
        const mid = {
          x: a.x + dir.x * (o.offset + o.width / 2),
          y: a.y + dir.y * (o.offset + o.width / 2),
        };
        if (dist(p, mid) < o.width / 2 + margin) return true;
      }
    }
    return false;
  }

  private draw_dim_line(a: Vec2, b: Vec2, label: Vec2): void {
    const ctx = this.ctx;
    const sa = this.toScreen(a);
    const sb = this.toScreen(b);
    const dx = sb.x - sa.x;
    const dy = sb.y - sa.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const side = (label.x - sa.x) * nx + (label.y - sa.y) * ny >= 0 ? 1 : -1;
    const gap = 16;
    const a2 = { x: sa.x + nx * side * gap, y: sa.y + ny * side * gap };
    const b2 = { x: sb.x + nx * side * gap, y: sb.y + ny * side * gap };
    ctx.save();
    ctx.strokeStyle = 'rgba(70, 58, 44, 0.38)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(a2.x, a2.y);
    ctx.lineTo(b2.x, b2.y);
    ctx.moveTo(sa.x + nx * side * 6, sa.y + ny * side * 6);
    ctx.lineTo(sa.x + nx * side * (gap + 5), sa.y + ny * side * (gap + 5));
    ctx.moveTo(sb.x + nx * side * 6, sb.y + ny * side * 6);
    ctx.lineTo(sb.x + nx * side * (gap + 5), sb.y + ny * side * (gap + 5));
    ctx.stroke();
    ctx.restore();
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
    const dark = document.documentElement.dataset.theme === 'dark';
    ctx.strokeStyle = mat === 'fliesen'
      ? dark ? 'rgba(40,48,56,0.18)' : 'rgba(80,90,100,0.12)'
      : dark ? 'rgba(90,60,30,0.14)' : 'rgba(110,78,42,0.09)';
    ctx.lineWidth = 1;
    const step = mat === 'fliesen' ? 40 : 28;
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
    let row = 0;
    for (let y = Math.floor(b.min.y / step) * step; y <= b.max.y; y += step) {
      const a = this.toScreen({ x: b.min.x, y });
      const c = this.toScreen({ x: b.max.x, y });
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(c.x, c.y);
      ctx.stroke();
      if (mat !== 'fliesen') {
        const plank = 118;
        const shift = row % 2 === 0 ? 0 : plank / 2;
        for (let x = Math.floor(b.min.x / plank) * plank + shift; x <= b.max.x; x += plank) {
          const p0 = this.toScreen({ x, y });
          const p1 = this.toScreen({ x, y: y + step });
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      }
      row += 1;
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
      ctx.strokeStyle = selected ? '#1b6b66' : '#8a6a45';
      ctx.lineWidth = selected ? 2.4 : 1.8;
      ctx.beginPath();
      ctx.moveTo(sa.x, sa.y);
      ctx.lineTo(sb.x, sb.y);
      ctx.stroke();
      const ang = Math.atan2(leaf.y - hinge.y, leaf.x - hinge.x);
      const open = swing === 1 ? ang - Math.PI / 2 : ang + Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(hinge.x, hinge.y);
      ctx.lineTo(hinge.x + Math.cos(open) * L, hinge.y + Math.sin(open) * L);
      ctx.stroke();
      const start = swing === 1 ? ang - Math.PI / 2 : ang;
      const end = swing === 1 ? ang : ang + Math.PI / 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(hinge.x, hinge.y, L, start, end, false);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = selected ? 'rgba(27,107,102,0.18)' : 'rgba(126,182,214,0.35)';
      ctx.strokeStyle = selected ? '#1b6b66' : '#6aa3c7';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sa.x + nx * 4, sa.y + ny * 4);
      ctx.lineTo(sb.x + nx * 4, sb.y + ny * 4);
      ctx.lineTo(sb.x - nx * 4, sb.y - ny * 4);
      ctx.lineTo(sa.x - nx * 4, sa.y - ny * 4);
      ctx.closePath();
      ctx.fill();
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
    const kind = catalogById(f.catalogId)?.kind;
    if (kind === 'plant') {
      this.draw_plant(f, sel, collide);
    } else {
      ctx.save();
      ctx.shadowColor = 'rgba(30, 24, 18, 0.18)';
      ctx.shadowBlur = sel ? 10 : 6;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = f.color;
      ctx.globalAlpha = 0.96;
      ctx.fill();
      ctx.restore();
      ctx.lineWidth = sel ? 2.4 : 1;
      ctx.strokeStyle = collide ? '#e24a4a' : sel ? '#1b6b66' : 'rgba(40,32,24,0.42)';
      ctx.stroke();
      this.draw_glyph(f, pts);
    }
    const lang = store.settings.lang;
    const name = f.name || itemLabel(lang, f.catalogId) || catalogById(f.catalogId)?.id || '';
    if (sel) {
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      const p = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: Math.max(...ys) + 12 };
      this.label(p, name, 10);
    }
    if (sel && this.mode === 'edit') {
      for (const p of pts) {
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = '#1b6b66';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      const rh = this.toScreen(this.rotateHandlePos(f, corners));
      const mid = this.toScreen({
        x: (corners[0].x + corners[1].x) / 2,
        y: (corners[0].y + corners[1].y) / 2,
      });
      ctx.strokeStyle = '#1b6b66';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(mid.x, mid.y);
      ctx.lineTo(rh.x, rh.y);
      ctx.stroke();
      ctx.fillStyle = '#1b6b66';
      ctx.beginPath();
      ctx.arc(rh.x, rh.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(rh.x, rh.y, 3.5, 0, Math.PI * 2);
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
      'rgba(255,252,248,0.96)',
      '#3d3832',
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

  private draw_plant(f: Furniture, sel: boolean, collide: boolean): void {
    const ctx = this.ctx;
    const c = this.toScreen({ x: f.x, y: f.y });
    const r = Math.max(7, (Math.min(f.w, f.d) * this.zoom) / 2);
    ctx.save();
    ctx.shadowColor = 'rgba(30, 24, 18, 0.16)';
    ctx.shadowBlur = sel ? 8 : 4;
    ctx.fillStyle = '#6b4a32';
    ctx.beginPath();
    ctx.arc(c.x, c.y + r * 0.18, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = f.color;
    for (const [dx, dy, s] of [
      [0, -0.18, 0.62],
      [-0.34, 0.08, 0.4],
      [0.34, 0.08, 0.4],
      [0, 0.22, 0.34],
    ] as const) {
      ctx.beginPath();
      ctx.ellipse(c.x + dx * r, c.y + dy * r, r * s, r * s * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    if (sel || collide) {
      ctx.strokeStyle = collide ? '#e24a4a' : '#1b6b66';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r + 2, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private draw_glyph(f: Furniture, pts: Vec2[]): void {
    const kind = catalogById(f.catalogId)?.kind;
    if (!kind) return;
    if (kind !== 'plant' && this.zoom * Math.min(f.w, f.d) < 12) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.clip();
    ctx.strokeStyle = 'rgba(36,28,22,0.62)';
    ctx.fillStyle = 'rgba(255,252,248,0.5)';
    ctx.lineWidth = 1.35;
    const c = this.toScreen({ x: f.x, y: f.y });
    const rad = (-f.rot * Math.PI) / 180;
    ctx.translate(c.x, c.y);
    ctx.rotate(rad);
    const w = f.w * this.zoom;
    const d = f.d * this.zoom;
    if (kind === 'bed') {
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      this.round_rect(-w * 0.42, -d * 0.46, w * 0.84, d * 0.2, 4);
      ctx.fill();
      ctx.stroke();
      this.round_rect(-w * 0.36, -d * 0.42, w * 0.3, d * 0.13, 3);
      ctx.stroke();
      this.round_rect(w * 0.06, -d * 0.42, w * 0.3, d * 0.13, 3);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      this.round_rect(-w * 0.4, -d * 0.18, w * 0.8, d * 0.56, 5);
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'sofa' || kind === 'armchair') {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      this.round_rect(-w * 0.46, -d * 0.46, w * 0.92, d * 0.2, 4);
      ctx.fill();
      ctx.stroke();
      this.round_rect(-w * 0.46, -d * 0.22, w * 0.14, d * 0.64, 3);
      ctx.stroke();
      this.round_rect(w * 0.32, -d * 0.22, w * 0.14, d * 0.64, 3);
      ctx.stroke();
      this.round_rect(-w * 0.28, -d * 0.18, w * 0.56, d * 0.52, 4);
      ctx.stroke();
    } else if (kind === 'table' || kind === 'desk') {
      this.round_rect(-w * 0.42, -d * 0.38, w * 0.84, d * 0.76, 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-w * 0.22, 0);
      ctx.lineTo(w * 0.22, 0);
      ctx.stroke();
    } else if (kind === 'chair' || kind === 'stool') {
      ctx.beginPath();
      ctx.ellipse(0, d * 0.06, w * 0.28, d * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -d * 0.22, Math.min(w, d) * 0.16, Math.PI, 0);
      ctx.stroke();
    } else if (kind === 'wardrobe' || kind === 'dresser' || kind === 'shelf') {
      ctx.beginPath();
      ctx.moveTo(0, -d * 0.38);
      ctx.lineTo(0, d * 0.38);
      ctx.stroke();
      ctx.fillStyle = 'rgba(30,24,18,0.55)';
      ctx.beginPath();
      ctx.arc(-w * 0.08, 0, 1.6, 0, Math.PI * 2);
      ctx.arc(w * 0.08, 0, 1.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'toilet') {
      ctx.strokeRect(-w * 0.28, -d * 0.42, w * 0.56, d * 0.22);
      ctx.beginPath();
      ctx.ellipse(0, d * 0.1, w * 0.28, d * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (kind === 'bathtub' || kind === 'shower' || kind === 'basin' || kind === 'sink') {
      this.round_rect(-w * 0.38, -d * 0.34, w * 0.76, d * 0.68, 6);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(w, d) * 0.08, 0, Math.PI * 2);
      ctx.stroke();
    } else if (kind === 'plant') {
      ctx.fillStyle = 'rgba(90,58,36,0.55)';
      ctx.beginPath();
      ctx.ellipse(0, d * 0.16, w * 0.22, d * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(46,122,62,0.85)';
      for (const [lx, ly, r] of [
        [0, -0.08, 0.28],
        [-0.16, 0.02, 0.18],
        [0.16, 0.02, 0.18],
      ] as const) {
        ctx.beginPath();
        ctx.ellipse(lx * w, ly * d, w * r, d * r, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'crate') {
      this.round_rect(-w * 0.38, -d * 0.34, w * 0.76, d * 0.68, 3);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-w * 0.38, 0);
      ctx.lineTo(w * 0.38, 0);
      ctx.stroke();
    } else if (kind === 'tv') {
      ctx.fillStyle = 'rgba(20,20,22,0.55)';
      this.round_rect(-w * 0.42, -d * 0.28, w * 0.84, d * 0.56, 2);
      ctx.fill();
    } else if (kind === 'lamp') {
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(w, d) * 0.28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(w, d) * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private round_rect(x: number, y: number, w: number, h: number, r: number): void {
    const ctx = this.ctx;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }

  private label(
    p: Vec2,
    text: string,
    size = 11,
    bg = 'rgba(255,252,248,0.94)',
    fg = '#1d1a16',
  ): void {
    const ctx = this.ctx;
    ctx.font = `650 ${size}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 8;
    ctx.fillStyle = bg;
    ctx.beginPath();
    const rx = p.x - w / 2,
      ry = p.y - size * 0.7,
      rw = w,
      rh = size * 1.4;
    if (typeof ctx.roundRect === 'function') ctx.roundRect(rx, ry, rw, rh, 8);
    else ctx.rect(rx, ry, rw, rh);
    ctx.fill();
    ctx.strokeStyle = 'rgba(70, 58, 44, 0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();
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
