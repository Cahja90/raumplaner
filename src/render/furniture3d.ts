import * as THREE from 'three';
import type { CatalogItem } from '../catalog/items';
import type { Furniture } from '../model/types';

const cm = (n: number) => n / 100;

function mat(color: number | string, extra: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.75,
    metalness: 0,
    ...extra,
  });
}

function box(w: number, h: number, d: number, material: THREE.Material, y = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.y = y;
  return m;
}

function table(w: number, h: number, d: number, top: number, legs = 0x2a2a28) {
  const g = new THREE.Group();
  g.add(box(w, 0.04, d, mat(top), h - 0.02));
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const lg = box(0.04, h - 0.04, 0.04, mat(legs), (h - 0.04) / 2);
      lg.position.set(sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06));
      g.add(lg);
    }
  return g;
}

function wardrobe(w: number, h: number, d: number, color: number) {
  const g = new THREE.Group();
  g.add(box(w, h, d, mat(color), h / 2));
  const gap = box(0.01, h * 0.88, 0.01, mat(0x222222), h / 2);
  gap.position.z = d / 2;
  g.add(gap);
  for (const x of [-0.06, 0.06]) {
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.01, 0.12, 8),
      mat(0xc0c0c0, { metalness: 0.8, roughness: 0.3 }),
    );
    handle.rotation.x = Math.PI / 2;
    handle.position.set(x, h * 0.55, d / 2 + 0.01);
    g.add(handle);
  }
  return g;
}

function dresser(w: number, h: number, d: number, color: number) {
  const g = new THREE.Group();
  g.add(box(w, h, d, mat(color), h / 2));
  const n = 3;
  for (let i = 0; i < n; i++) {
    const drawer = box(w - 0.06, h / n - 0.04, 0.01, mat(color), 0);
    drawer.position.set(0, (i + 0.5) * (h / n), d / 2);
    g.add(drawer);
  }
  return g;
}

function shelf(w: number, h: number, d: number, color: number) {
  const g = new THREE.Group();
  const sideL = box(0.03, h, d, mat(color), h / 2);
  const sideR = sideL.clone();
  sideL.position.x = -w / 2 + 0.015;
  sideR.position.x = w / 2 - 0.015;
  g.add(sideL, sideR);
  const n = 4;
  for (let i = 0; i < n; i++) g.add(box(w, 0.025, d, mat(color), 0.06 + (i * (h - 0.1)) / (n - 1)));
  return g;
}

function bed(w: number, _h: number, d: number, color: number) {
  const g = new THREE.Group();
  g.add(box(w, 0.18, d, mat(0x5a4030), 0.12));
  g.add(box(w - 0.04, 0.14, d - 0.06, mat(color), 0.25));
  const duvet = box(w - 0.02, 0.08, d * 0.72, mat(0xcfcaca), 0.34);
  duvet.position.z = 0.12;
  const pillow = box(w * 0.7, 0.1, 0.32, mat(0xe8e6e2), 0.38);
  pillow.position.z = -d / 2 + 0.28;
  g.add(duvet, pillow);
  return g;
}

function sofa(w: number, h: number, d: number, color: number) {
  const g = new THREE.Group();
  g.add(box(w, 0.42, d, mat(color), 0.21));
  const back = box(w, h - 0.42, 0.16, mat(color), 0.42 + (h - 0.42) / 2);
  back.position.z = -d / 2 + 0.08;
  const armL = box(0.12, 0.58, d, mat(color), 0.29);
  const armR = armL.clone();
  armL.position.x = -w / 2 + 0.06;
  armR.position.x = w / 2 - 0.06;
  g.add(back, armL, armR);
  return g;
}

function armchair(w: number, h: number, d: number, color: number) {
  return sofa(w, h, d, color);
}

function chair(w: number, h: number, d: number, color: number) {
  const g = new THREE.Group();
  g.add(box(w, 0.05, d, mat(color), 0.45));
  const back = box(w, h - 0.5, 0.05, mat(color), 0.5 + (h - 0.5) / 2);
  back.position.z = -d / 2 + 0.03;
  g.add(back);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const lg = box(0.03, 0.45, 0.03, mat(0x333), 0.225);
      lg.position.set(sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05));
      g.add(lg);
    }
  return g;
}

function stool(w: number, h: number, d: number, color: number) {
  const g = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, 0.04, 20), mat(color));
  seat.position.y = h;
  g.add(seat);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const lg = box(0.025, h, 0.025, mat(0x2a4a8a), h / 2);
      lg.position.set(sx * w * 0.28, 0, sz * d * 0.28);
      g.add(lg);
    }
  return g;
}

function plant(w: number, h: number, _d: number, color: number) {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(w * 0.35, w * 0.28, h * 0.25, 10),
    mat(0x7a4a32),
  );
  pot.position.y = h * 0.125;
  g.add(pot);
  for (let i = 0; i < 5; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(w * 0.28, 8, 6), mat(color));
    const a = i * 1.3;
    leaf.position.set(Math.cos(a) * w * 0.15, h * 0.45 + (i % 2) * 0.06, Math.sin(a) * w * 0.15);
    leaf.scale.set(1, 0.7, 1.1);
    g.add(leaf);
  }
  return g;
}

function lamp(w: number, h: number, _d: number, color: number) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, h * 0.8, 8), mat(0x333));
  pole.position.y = h * 0.4;
  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(w * 0.35, w * 0.45, h * 0.2, 12, 1, true),
    mat(color),
  );
  shade.position.y = h * 0.85;
  g.add(pole, shade);
  return g;
}

function rug(w: number, _h: number, d: number, color: number) {
  const g = new THREE.Group();
  g.add(box(w, 0.02, d, mat(color), 0.01));
  return g;
}

function tv(w: number, h: number, d: number, color: number) {
  const g = new THREE.Group();
  g.add(box(w, h, Math.max(d, 0.06), mat(color), h / 2 + 0.1));
  const stand = box(w * 0.3, 0.1, 0.2, mat(0x222), 0.05);
  g.add(stand);
  return g;
}

function fridge(w: number, h: number, d: number, color: number) {
  const g = new THREE.Group();
  g.add(box(w, h, d, mat(color, { roughness: 0.4, metalness: 0.2 }), h / 2));
  const handle = box(0.02, 0.3, 0.02, mat(0x888), h * 0.6);
  handle.position.set(w / 2, 0, d / 2);
  g.add(handle);
  return g;
}

function crate(w: number, h: number, d: number, color: number) {
  const g = new THREE.Group();
  g.add(box(w, h, d, mat(color), h / 2));
  g.add(box(w - 0.04, 0.06, d - 0.04, mat(0x8a0e14), h - 0.02));
  return g;
}

function sink(w: number, h: number, d: number, color: number) {
  const g = dresser(w, h, d, color);
  const basin = box(w * 0.6, 0.04, d * 0.5, mat(0xd0d4d8), h + 0.02);
  g.add(basin);
  return g;
}

function nightstand(w: number, h: number, d: number, color: number) {
  return dresser(w, h, d, color);
}

function toilet(w: number, h: number, d: number, color: number) {
  const g = new THREE.Group();
  const bowl = new THREE.Mesh(
    new THREE.CylinderGeometry(w * 0.42, w * 0.32, h * 0.45, 16),
    mat(color),
  );
  bowl.position.set(0, h * 0.28, d * 0.08);
  const tank = box(w * 0.7, h * 0.45, d * 0.22, mat(color), h * 0.55);
  tank.position.z = -d / 2 + d * 0.14;
  g.add(bowl, tank);
  return g;
}

function bathtub(w: number, h: number, d: number, color: number) {
  const g = new THREE.Group();
  g.add(box(w, h, d, mat(color, { roughness: 0.35 }), h / 2));
  const inner = box(w - 0.12, 0.04, d - 0.12, mat(0xd5e4ee, { roughness: 0.2 }), h - 0.02);
  g.add(inner);
  return g;
}

function shower(w: number, h: number, d: number, color: number) {
  const g = new THREE.Group();
  g.add(box(w, 0.06, d, mat(0xe8eef2), 0.03));
  const glass = new THREE.MeshStandardMaterial({
    color,
    transparent: true,
    opacity: 0.28,
    roughness: 0.1,
  });
  const wall_a = box(w, h, 0.02, glass, h / 2);
  wall_a.position.z = d / 2;
  const wall_b = box(0.02, h, d, glass, h / 2);
  wall_b.position.x = w / 2;
  g.add(wall_a, wall_b);
  return g;
}

function basin(w: number, h: number, d: number, color: number) {
  const g = new THREE.Group();
  g.add(box(w * 0.18, h * 0.7, d * 0.18, mat(color), h * 0.35));
  const top = box(w, 0.08, d, mat(color, { roughness: 0.3 }), h * 0.78);
  g.add(top);
  const bowl = box(w * 0.55, 0.05, d * 0.45, mat(0xd5e4ee), h * 0.82);
  g.add(bowl);
  return g;
}

const makers: Record<
  CatalogItem['kind'],
  (w: number, h: number, d: number, c: number) => THREE.Group
> = {
  wardrobe,
  dresser,
  shelf,
  bed,
  sofa,
  armchair,
  table,
  desk: table,
  chair,
  stool,
  plant,
  lamp,
  rug,
  tv,
  fridge,
  crate,
  sink,
  nightstand,
  toilet,
  bathtub,
  shower,
  basin,
};

export function makeFurnitureMesh(f: Furniture, kind: CatalogItem['kind']): THREE.Group {
  const color = new THREE.Color(f.color).getHex();
  const g = makers[kind](cm(f.w), cm(f.h), cm(f.d), color);
  g.userData.furnitureId = f.id;
  g.position.set(cm(f.x), 0, cm(f.y));
  g.rotation.y = -(f.rot * Math.PI) / 180;
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = false;
      o.receiveShadow = false;
      o.userData.furnitureId = f.id;
    }
  });
  return g;
}
