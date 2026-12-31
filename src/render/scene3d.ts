import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { catalogById } from '../catalog/items';
import { dist, edgeAt, pointInPolygon } from '../model/geometry';
import { floor_preset } from '../model/materials';
import { store } from '../model/store';
import type { FloorMaterial, Furniture, Opening, Plan, Room, Vec2 } from '../model/types';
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
      antialias: true,
      alpha: false,
      powerPreference: 'default',
      precision: 'mediump',
      failIfMajorPerformanceCaveat: false,
      preserveDrawingBuffer: true,
    });
    this.renderer.setClearColor(0xf1ebe3, 1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.05, 200);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.04;
    this.controls.minDistance = 1;
    this.controls.maxDistance = 80;
    this.controls.addEventListener('change', () => this.requestRender());
    this.scene.background = new THREE.Color(0xf1ebe3);
    this.scene.fog = new THREE.Fog(0xf1ebe3, 18, 42);
    this.scene.add(this.root);
    this.add_ground();
    this.addLights();
    this.apply_theme();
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
    this.camera.fov = 52;
    this.camera.updateProjectionMatrix();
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
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width > 2 && rect.height > 2) {
      this.camera.aspect = rect.width / rect.height;
      this.camera.updateProjectionMatrix();
    }
    const box = this.contentBox();
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    this.camera.fov = fromAbove ? 36 : 40;
    this.camera.updateProjectionMatrix();
    this.controls.target.set(center.x, fromAbove ? 0.15 : center.y * 0.32, center.z);
    if (fromAbove) {
      const fov = (this.camera.fov * Math.PI) / 180;
      const aspect = Math.max(0.2, this.camera.aspect);
      const horiz = 2 * Math.atan(Math.tan(fov / 2) * aspect);
      const margin = aspect < 0.85 ? 0.6 : 0.68;
      const distY = Math.max(
        (size.z * margin) / Math.tan(fov / 2),
        (size.x * margin) / Math.tan(horiz / 2),
      );
      this.camera.position.set(center.x, Math.max(4, distY), center.z + 0.01);
    } else {
      const fov = (this.camera.fov * Math.PI) / 180;
      const aspect = Math.max(0.35, this.camera.aspect);
      const fit = Math.max(size.y * 1.08, size.z * 1.02, (size.x * 1.02) / aspect);
      const dist = Math.max(3.4, (fit * 0.54) / Math.tan(fov / 2));
      const dir = new THREE.Vector3(0.58, 0.46, 0.7).normalize();
      this.camera.position.copy(this.controls.target).addScaledVector(dir, dist);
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
    this.apply_theme();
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
        this.cut_near_walls();
        this.renderer.render(this.scene, this.camera);
        this.dirty = false;
      }
    };
    tick();
  }

  private addLights(): void {
    const hemi = new THREE.HemisphereLight(0xfff8f0, 0xd4c4b0, 0.92);
    const dir = new THREE.DirectionalLight(0xfff4e6, 1.12);
    dir.position.set(4.6, 11.2, 3.6);
    dir.castShadow = true;
    dir.shadow.mapSize.set(2048, 2048);
    dir.shadow.camera.near = 1;
    dir.shadow.camera.far = 40;
    dir.shadow.camera.left = -12;
    dir.shadow.camera.right = 12;
    dir.shadow.camera.top = 12;
    dir.shadow.camera.bottom = -12;
    dir.shadow.bias = -0.0006;
    dir.shadow.radius = 4;
    const fill = new THREE.DirectionalLight(0xe4eef6, 0.42);
    fill.position.set(-6, 5, -4);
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
    const prev = this.camera.aspect;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    //seitenverhaeltnis aendert sich, ansicht neu einpassen
    if (!this.walk && Math.abs(prev - this.camera.aspect) > 0.01) this.frame(this.topView);
    else this.requestRender();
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

  private cut_near_walls(): void {
    const cut = !this.topView && !this.walk;
    const dx = this.camera.position.x - this.controls.target.x;
    const dz = this.camera.position.z - this.controls.target.z;
    const len = Math.hypot(dx, dz) || 1;
    for (const child of this.root.children) {
      const out = child.userData.wall_out as { x: number; z: number } | undefined;
      if (!out || !(child instanceof THREE.Mesh)) continue;
      child.visible = true;
      const facing = (out.x * dx) / len + (out.z * dz) / len;
      const fade = cut && facing >= 0.08;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const raw of mats) {
        if (!(raw instanceof THREE.MeshStandardMaterial)) continue;
        if (raw.userData.base_opacity == null) {
          raw.userData.base_opacity = raw.opacity;
          raw.userData.base_transparent = raw.transparent;
          raw.userData.base_depth = raw.depthWrite;
        }
        const next_transparent = fade || Boolean(raw.userData.base_transparent);
        if (raw.transparent !== next_transparent) raw.needsUpdate = true;
        raw.transparent = next_transparent;
        raw.opacity = fade ? 0.34 : Number(raw.userData.base_opacity);
        raw.depthWrite = fade ? false : Boolean(raw.userData.base_depth);
      }
    }
  }

  private add_ground(): void {
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(22, 64),
      new THREE.MeshStandardMaterial({ color: 0xe7e0d6, roughness: 1, metalness: 0 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.03;
    ground.receiveShadow = true;
    ground.name = 'ground';
    this.scene.add(ground);
  }

  private apply_theme(): void {
    const dark = document.documentElement.dataset.theme === 'dark';
    const bg = dark ? 0x161412 : 0xf1ebe3;
    const ground_color = dark ? 0x221f1b : 0xe7e0d6;
    this.renderer.setClearColor(bg, 1);
    this.scene.background = new THREE.Color(bg);
    if (this.scene.fog instanceof THREE.Fog) this.scene.fog.color.setHex(bg);
    const ground = this.scene.getObjectByName('ground');
    if (ground instanceof THREE.Mesh && ground.material instanceof THREE.MeshStandardMaterial) {
      ground.material.color.setHex(ground_color);
    }
  }

  private contentBox(): THREE.Box3 {
    const box = new THREE.Box3();
    if (!store.plan.rooms.length) {
      box.set(new THREE.Vector3(-2, 0, -2), new THREE.Vector3(2, 2, 2));
      return box;
    }
    box.makeEmpty();
    let wall_pad = 0.12;
    for (const r of store.plan.rooms) {
      for (const v of r.vertices) box.expandByPoint(new THREE.Vector3(M(v.x), 0, M(v.y)));
      box.expandByPoint(new THREE.Vector3(0, M(r.height), 0));
      wall_pad = Math.max(wall_pad, M(r.wallThickness));
    }
    box.min.x -= wall_pad;
    box.max.x += wall_pad;
    box.min.z -= wall_pad;
    box.max.z += wall_pad;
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
    map_floor_uv(geo);
    const preset = floor_preset(room.floorMaterial);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: preset.roughness,
        metalness: 0,
        map: floor_texture(room.floorMaterial, room.floorColor),
      }),
    );
    mesh.position.y = 0.002;
    mesh.receiveShadow = true;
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
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.86, metalness: 0 });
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
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.wall_out = { x: -inward.x, z: -inward.y };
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
        glass.userData.wall_out = { x: -inward.x, z: -inward.y };
        this.root.add(glass);
      } else {
        addSlab(s, e, M(o.height), H);
        const mid = along((s + e) / 2);
        const leaf = new THREE.Mesh(
          new THREE.BoxGeometry(M(e - s) * 0.92, M(o.height) * 0.96, Math.max(0.03, T * 0.35)),
          new THREE.MeshStandardMaterial({ color: 0xc4a882, roughness: 0.62 }),
        );
        leaf.position.set(
          M(mid.x + inward.x * (thicknessCm / 2)),
          M(o.height) * 0.48,
          M(mid.y + inward.y * (thicknessCm / 2)),
        );
        leaf.rotation.y = -Math.atan2(dir.y, dir.x);
        leaf.castShadow = true;
        leaf.userData.wall_out = { x: -inward.x, z: -inward.y };
        this.root.add(leaf);
      }
      cursor = e;
    }
    addSlab(cursor, L, 0, H);
  }
}

interface OpeningAlong extends Opening {
  offset: number;
}

function map_floor_uv(geo: THREE.BufferGeometry): void {
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  if (!pos || !uv) return;
  //weltmassstab, damit parkett in jedem raum gleich gross bleibt
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / 1.35, pos.getZ(i) / 1.35);
  }
  uv.needsUpdate = true;
}

function floor_texture(material: FloorMaterial | undefined, color: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 512, 512);
    if (material === 'fliesen') {
      ctx.strokeStyle = 'rgba(70, 78, 86, 0.22)';
      ctx.lineWidth = 3;
      for (let i = 0; i <= 512; i += 128) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 512);
        ctx.moveTo(0, i);
        ctx.lineTo(512, i);
        ctx.stroke();
      }
    } else if (material === 'parkett' || material === 'laminat' || material === 'vinyl') {
      const plank_h = 36;
      const plank_w = 168;
      for (let row = 0; row < 512 / plank_h; row++) {
        const y = row * plank_h;
        const shift = row % 2 === 0 ? 0 : plank_w / 2;
        for (let x = -plank_w; x < 512 + plank_w; x += plank_w) {
          const tone = ((row * 5 + Math.round(x)) % 7) * 3 - 8;
          ctx.fillStyle = shade_hex(color, tone);
          ctx.fillRect(x + shift + 1, y + 1, plank_w - 2, plank_h - 2);
          ctx.strokeStyle = 'rgba(92, 62, 32, 0.16)';
          ctx.beginPath();
          ctx.moveTo(x + shift + 8, y + 10);
          ctx.lineTo(x + shift + plank_w - 10, y + 12);
          ctx.moveTo(x + shift + 14, y + 24);
          ctx.lineTo(x + shift + plank_w - 16, y + 22);
          ctx.stroke();
        }
      }
    } else {
      for (let i = 0; i < 220; i++) {
        ctx.fillStyle = `rgba(255,255,255,${0.035 + (i % 5) * 0.01})`;
        ctx.fillRect((i * 17) % 512, (i * 29) % 512, 5, 5);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function shade_hex(color: string, delta: number): string {
  const raw = color.replace('#', '');
  const n = Number.parseInt(raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw, 16);
  if (!Number.isFinite(n)) return color;
  const clamp = (v: number) => Math.max(0, Math.min(255, v));
  const r = clamp(((n >> 16) & 255) + delta);
  const g = clamp(((n >> 8) & 255) + delta);
  const b = clamp((n & 255) + delta);
  return `rgb(${r}, ${g}, ${b})`;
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
