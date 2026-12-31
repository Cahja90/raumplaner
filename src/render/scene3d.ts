import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { catalogById } from '../catalog/items';
import { dist, edgeAt, pointInPolygon } from '../model/geometry';
import { floor_preset } from '../model/materials';
import { store } from '../model/store';
import type { Furniture, Opening, Plan, Room, Vec2 } from '../model/types';
import { makeFurnitureMesh } from './furniture3d';

const M = (cm: number) => cm / 100;

export class Scene3D {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly root = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private dirty = true;
  private ro: ResizeObserver | null = null;
  ceiling = false;
  topView = true;
  walk = false;
  mode: 'look' | 'edit' = 'look';
  private drag: { id: string; dx: number; dz: number } | null = null;
  private pointers = 0;
  private look: { x: number; y: number; yaw: number; pitch: number } | null = null;
  private yaw = 0;
  private pitch = 0;
  walk_forward = 0;
  walk_strafe = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'default',
      precision: 'mediump',
      failIfMajorPerformanceCaveat: false,
      preserveDrawingBuffer: true,
    });
    this.renderer.setClearColor(0xe7e1d6, 1);
    this.renderer.shadowMap.enabled = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.05, 200);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.04;
    this.controls.minDistance = 1;
    this.controls.maxDistance = 80;
    this.controls.addEventListener('change', () => this.requestRender());
    this.scene.background = new THREE.Color(0xe7e1d6);
    this.scene.add(this.root);
    this.addLights();
    this.bind();
    this.resize();
  }

  dispose(): void {
    this.ro?.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
  }

  requestRender(): void {
    this.dirty = true;
  }

  setTopView(on: boolean): void {
    this.walk = false;
    this.topView = on;
    this.controls.enabled = this.mode === 'look';
    this.frame(on);
  }

  set_walk(on: boolean): void {
    this.walk = on;
    this.controls.enabled = !on && this.mode === 'look';
    if (!on) {
      this.frame(this.topView);
      return;
    }
    const room = store.plan.rooms[0];
    const cx = room ? room.vertices.reduce((s, v) => s + v.x, 0) / room.vertices.length / 100 : 0;
    const cz = room ? room.vertices.reduce((s, v) => s + v.y, 0) / room.vertices.length / 100 : 0;
    const eye = new THREE.Vector3(cx - 1.1, 1.55, cz - 0.7);
    const target = new THREE.Vector3(cx + 0.4, 1.35, cz + 0.3);
    this.camera.position.copy(eye);
    const dir = target.clone().sub(eye).normalize();
    this.yaw = Math.atan2(dir.x, dir.z);
    this.pitch = Math.asin(Math.max(-0.6, Math.min(0.5, dir.y)));
    this.controls.target.copy(target);
    this.apply_walk_look();
    this.requestRender();
  }

  private apply_walk_look(): void {
    const dir = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    );
    this.camera.lookAt(this.camera.position.clone().add(dir));
  }

  step_walk(dt: number): void {
    if (!this.walk) return;
    const speed = 1.8 * dt;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const nx = this.camera.position.x + (fx * this.walk_forward + fz * this.walk_strafe) * speed;
    const nz = this.camera.position.z + (fz * this.walk_forward - fx * this.walk_strafe) * speed;
    const inside = store.plan.rooms.some((r) =>
      pointInPolygon({ x: nx * 100, y: nz * 100 }, r.vertices),
    );
    if (inside || !store.plan.rooms.length) {
      this.camera.position.x = nx;
      this.camera.position.z = nz;
    }
    this.camera.position.y = 1.6;
    this.apply_walk_look();
    this.requestRender();
  }

  frame(fromAbove = this.topView): void {
    const box = this.contentBox();
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const radius = Math.max(size.x, size.z, 2);
    this.controls.target.copy(center);
    if (fromAbove) {
      const fov = (this.camera.fov * Math.PI) / 180;
      const aspect = Math.max(0.2, this.camera.aspect);
      const horiz = 2 * Math.atan(Math.tan(fov / 2) * aspect);
      const distY = Math.max(
        (size.z * 0.55) / Math.tan(fov / 2),
        (size.x * 0.55) / Math.tan(horiz / 2),
      );
      this.camera.position.set(center.x, Math.max(3, distY) + size.y, center.z + 0.01);
    } else {
      this.camera.position.set(center.x + radius * 0.7, radius * 0.7, center.z + radius * 0.9);
    }
    this.controls.update();
    this.requestRender();
  }

  rebuild(): void {
    while (this.root.children.length) {
      const obj = this.root.children[0];
      this.root.remove(obj);
      obj.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) m.dispose();
        }
      });
    }
    this.buildPlan(store.plan);
    this.requestRender();
  }

  private structureSig = '';

  syncFromStore(): void {
    const sig =
      store.plan.rooms
        .map((r) =>
          [
            r.id,
            r.height,
            r.wallThickness,
            r.wallColor,
            r.floorColor,
            JSON.stringify(r.vertices),
            JSON.stringify(r.openings),
          ].join(':'),
        )
        .join('|') +
      '#' +
      store.plan.furniture
        .map((f) => `${f.id}:${f.w}:${f.d}:${f.h}:${f.color}:${f.catalogId}`)
        .join(',') +
      `#c${this.ceiling ? 1 : 0}#w${this.walk ? 1 : 0}`;
    if (sig !== this.structureSig) {
      this.structureSig = sig;
      this.rebuild();
      return;
    }
    for (const child of this.root.children) {
      const id = child.userData.furnitureId as string | undefined;
      if (!id) continue;
      const f = store.plan.furniture.find((x) => x.id === id);
      if (!f) continue;
      child.position.set(M(f.x), 0, M(f.y));
      child.rotation.y = -(f.rot * Math.PI) / 180;
    }
    this.requestRender();
  }

  startLoop(): void {
    const tick = () => {
      requestAnimationFrame(tick);
      const spinning = this.controls.enabled && this.controls.autoRotate;
      if (this.walk) this.step_walk(0.016);
      else if (this.controls.enabled) this.controls.update();
      if (this.dirty || spinning || this.walk) {
        this.renderer.render(this.scene, this.camera);
        this.dirty = false;
      }
    };
    tick();
  }

  private addLights(): void {
    const hemi = new THREE.HemisphereLight(0xf0f4ff, 0x6a645c, 0.9);
    const dir = new THREE.DirectionalLight(0xffffff, 0.7);
    dir.position.set(4, 10, 6);
    const fill = new THREE.DirectionalLight(0xdde8ff, 0.25);
    fill.position.set(-6, 4, -3);
    this.scene.add(hemi, dir, fill);
  }

  private bind(): void {
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.canvas);
    const el = this.canvas;
    el.addEventListener('pointerdown', (e) => this.onDown(e));
    el.addEventListener('pointermove', (e) => this.onMove(e));
    el.addEventListener('pointerup', (e) => this.onUp(e));
    el.addEventListener('pointercancel', (e) => this.onUp(e));
  }

  resize(): void {
    const r = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height));
    const pr = Math.min(1.5, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.requestRender();
  }

  private setPointer(e: PointerEvent): void {
    const r = this.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    this.pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  }

  private hitFurniture(e: PointerEvent): Furniture | null {
    this.setPointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.root.children, true);
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      while (o) {
        const id = o.userData.furnitureId as string | undefined;
        if (id) return store.plan.furniture.find((f) => f.id === id) ?? null;
        o = o.parent;
      }
    }
    return null;
  }

  private groundPoint(e: PointerEvent): Vec2 | null {
    this.setPointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(plane, hit)) return { x: hit.x * 100, y: hit.z * 100 };
    return null;
  }

  private onDown(e: PointerEvent): void {
    this.pointers += 1;
    if (this.walk) {
      this.look = { x: e.clientX, y: e.clientY, yaw: this.yaw, pitch: this.pitch };
      this.controls.enabled = false;
      return;
    }
    if (this.mode !== 'edit' || store.tool !== 'select' || this.pointers > 1) {
      this.controls.enabled = this.mode === 'look' || this.pointers > 1;
      return;
    }
    const f = this.hitFurniture(e);
    if (f) {
      e.stopPropagation();
      const gp = this.groundPoint(e);
      store.selectFurniture(f.id);
      store.beginChange();
      this.drag = { id: f.id, dx: (gp?.x ?? f.x) - f.x, dz: (gp?.y ?? f.y) - f.y };
      this.controls.enabled = false;
    } else {
      this.controls.enabled = true;
    }
  }

  private onMove(e: PointerEvent): void {
    if (this.walk && this.look) {
      this.yaw = this.look.yaw - (e.clientX - this.look.x) * 0.005;
      this.pitch = Math.max(
        -0.6,
        Math.min(0.5, this.look.pitch - (e.clientY - this.look.y) * 0.004),
      );
      this.apply_walk_look();
      this.requestRender();
      return;
    }
    if (!this.drag) return;
    const gp = this.groundPoint(e);
    if (!gp) return;
    const drag = this.drag;
    store.mutate((plan) => {
      const f = plan.furniture.find((x) => x.id === drag.id);
      if (!f) return;
      f.x = gp.x - drag.dx;
      f.y = gp.y - drag.dz;
      if (store.settings.snap) {
        f.x = Math.round(f.x / 10) * 10;
        f.y = Math.round(f.y / 10) * 10;
      }
    }, false);
  }

  private onUp(_e: PointerEvent): void {
    this.look = null;
    this.pointers = Math.max(0, this.pointers - 1);
    if (this.drag) {
      store.commit();
      this.drag = null;
    }
    this.controls.enabled = this.mode === 'look';
  }

  syncControls(): void {
    this.controls.enabled = !this.walk && this.mode === 'look';
    this.requestRender();
  }

  private contentBox(): THREE.Box3 {
    const box = new THREE.Box3();
    if (!store.plan.rooms.length) {
      box.set(new THREE.Vector3(-2, 0, -2), new THREE.Vector3(2, 2, 2));
      return box;
    }
    box.makeEmpty();
    for (const r of store.plan.rooms) {
      for (const v of r.vertices) box.expandByPoint(new THREE.Vector3(M(v.x), 0, M(v.y)));
      box.expandByPoint(new THREE.Vector3(0, M(r.height), 0));
    }
    return box;
  }

  private buildPlan(plan: Plan): void {
    const drawn = new Set<string>();
    for (const room of plan.rooms) {
      this.buildFloor(room);
      if (this.ceiling) this.buildCeiling(room);
      for (let i = 0; i < room.vertices.length; i++) {
        const { a, b } = edgeAt(room.vertices, i);
        const key = edgeKey(a, b);
        if (drawn.has(key)) continue;
        drawn.add(key);
        const openings = collectOpenings(plan.rooms, a, b);
        this.buildWall(a, b, room.height, room.wallThickness, room.wallColor, openings);
      }
    }
    for (const f of plan.furniture) {
      const kind = catalogById(f.catalogId)?.kind ?? 'crate';
      this.root.add(makeFurnitureMesh(f, kind));
    }
  }

  private buildFloor(room: Room): void {
    const shape = new THREE.Shape();
    room.vertices.forEach((v, i) => {
      const x = M(v.x);
      const z = M(v.y);
      if (i === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
    });
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const preset = floor_preset(room.floorMaterial);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color: room.floorColor,
        roughness: preset.roughness,
        metalness: 0,
      }),
    );
    mesh.position.y = 0.002;
    this.root.add(mesh);
  }

  private buildCeiling(room: Room): void {
    const shape = new THREE.Shape();
    room.vertices.forEach((v, i) => {
      const x = M(v.x);
      const z = M(v.y);
      if (i === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
    });
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color: 0xf4f1ea,
        roughness: 0.9,
        side: THREE.DoubleSide,
      }),
    );
    mesh.position.y = M(room.height) - 0.01;
    this.root.add(mesh);
  }

  private buildWall(
    a: Vec2,
    b: Vec2,
    heightCm: number,
    thicknessCm: number,
    color: string,
    openings: OpeningAlong[],
  ): void {
    const L = dist(a, b);
    if (L < 1) return;
    const dir = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
    const inward = { x: -dir.y, y: dir.x };
    const H = M(heightCm);
    const T = M(thicknessCm);
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0 });
    const along = (t: number): Vec2 => ({ x: a.x + dir.x * t, y: a.y + dir.y * t });
    const sorted = [...openings].sort((x, y) => x.offset - y.offset);
    let cursor = 0;
    const addSlab = (from: number, to: number, y0: number, y1: number) => {
      const w = to - from;
      if (w < 0.5) return;
      const mid = along((from + to) / 2);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(M(w), y1 - y0, T), mat);
      mesh.position.set(
        M(mid.x + inward.x * (thicknessCm / 2)),
        (y0 + y1) / 2,
        M(mid.y + inward.y * (thicknessCm / 2)),
      );
      mesh.rotation.y = -Math.atan2(dir.y, dir.x);
      this.root.add(mesh);
    };
    for (const o of sorted) {
      const s = Math.max(0, Math.min(L, o.offset));
      const e = Math.max(0, Math.min(L, o.offset + o.width));
      addSlab(cursor, s, 0, H);
      if (o.type === 'window') {
        addSlab(s, e, 0, M(o.sill));
        addSlab(s, e, M(o.sill + o.height), H);
        const mid = along((s + e) / 2);
        const glass = new THREE.Mesh(
          new THREE.BoxGeometry(M(e - s) * 0.96, M(o.height) * 0.92, 0.02),
          new THREE.MeshStandardMaterial({
            color: 0x8ec4ea,
            transparent: true,
            opacity: 0.35,
            roughness: 0.1,
            metalness: 0.1,
          }),
        );
        glass.position.set(
          M(mid.x + inward.x * (thicknessCm / 2)),
          M(o.sill + o.height / 2),
          M(mid.y + inward.y * (thicknessCm / 2)),
        );
        glass.rotation.y = -Math.atan2(dir.y, dir.x);
        this.root.add(glass);
      } else {
        addSlab(s, e, M(o.height), H);
        const midStart = along(s);
        const leaf = new THREE.Mesh(
          new THREE.BoxGeometry(M(o.width) * 0.95, M(o.height) * 0.98, 0.04),
          new THREE.MeshStandardMaterial({ color: 0x6a5a48, roughness: 0.7 }),
        );
        const hinge = new THREE.Group();
        leaf.position.set(M(o.width) / 2, M(o.height) / 2, 0);
        hinge.add(leaf);
        hinge.position.set(M(midStart.x + inward.x * 2), 0, M(midStart.y + inward.y * 2));
        hinge.rotation.y = -Math.atan2(dir.y, dir.x) + Math.PI / 5;
        this.root.add(hinge);
      }
      cursor = e;
    }
    addSlab(cursor, L, 0, H);
  }
}

interface OpeningAlong extends Opening {
  offset: number;
}

function keyPoint(p: Vec2): string {
  return `${Math.round(p.x)}:${Math.round(p.y)}`;
}

function edgeKey(a: Vec2, b: Vec2): string {
  const ka = keyPoint(a);
  const kb = keyPoint(b);
  return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
}

function collectOpenings(rooms: Room[], a: Vec2, b: Vec2): OpeningAlong[] {
  const out: OpeningAlong[] = [];
  const L = dist(a, b) || 1;
  for (const room of rooms) {
    for (let i = 0; i < room.vertices.length; i++) {
      const e = edgeAt(room.vertices, i);
      const same = keyPoint(e.a) === keyPoint(a) && keyPoint(e.b) === keyPoint(b);
      const rev = keyPoint(e.a) === keyPoint(b) && keyPoint(e.b) === keyPoint(a);
      if (!same && !rev) continue;
      for (const o of room.openings.filter((op) => op.edge === i)) {
        const offset = same ? o.offset : L - o.offset - o.width;
        out.push({ ...o, offset });
      }
    }
  }
  return out;
}
