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
      lg.position.set(sx * (w / 2 - 0.06), (h - 0.04) / 2, sz * (d / 2 - 0.06));
      g.add(lg);
    }
  return g;
}

function wardrobe(w: number, h: number, d: number, color: number) {
  const g = new THREE.Group();
  const body = new THREE.Color(color).offsetHSL(0, 0, -0.04).getHex();
  g.add(box(w, h, d, mat(body), h / 2));
  const door_w = w / 2 - 0.012;
  const door_color = new THREE.Color(color).offsetHSL(0, -0.02, 0.05).getHex();
  for (const x of [-door_w / 2 - 0.004, door_w / 2 + 0.004]) {
    const door = box(door_w, h - 0.06, 0.018, mat(door_color), h / 2);
    door.position.set(x, h / 2, d / 2 + 0.004);
    g.add(door);
  }
  for (const x of [-0.05, 0.05]) {
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.14, 10),
      mat(0xc9c2b6, { metalness: 0.7, roughness: 0.28 }),
    );
    handle.position.set(x, h * 0.52, d / 2 + 0.02);
    g.add(handle);
  }
  const plinth = box(w - 0.02, 0.06, d - 0.02, mat(0x3a3128), 0.03);
  g.add(plinth);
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
  g.add(box(w, 0.16, d, mat(0x6a4e38), 0.1));
  const head = box(w, 0.62, 0.06, mat(0x6a4e38), 0.42);
  head.position.z = -d / 2 + 0.03;
  g.add(head);
  g.add(box(w - 0.04, 0.12, d - 0.08, mat(color), 0.26));
  const duvet = box(w - 0.02, 0.07, d * 0.68, mat(0xcfc4b4), 0.34);
  duvet.position.z = 0.14;
  const pillow_l = box(w * 0.38, 0.09, 0.28, mat(0xf3efe8), 0.38);
  const pillow_r = pillow_l.clone();
  pillow_l.position.set(-w * 0.2, 0.38, -d / 2 + 0.28);
  pillow_r.position.set(w * 0.2, 0.38, -d / 2 + 0.28);
  g.add(duvet, pillow_l, pillow_r);
  return g;
}

function sofa(w: number, h: number, d: number, color: number) {
  const g = new THREE.Group();
  g.add(box(w, 0.28, d, mat(color), 0.2));
  const back = box(w - 0.08, h - 0.38, 0.14, mat(color), 0.4 + (h - 0.38) / 2);
  back.position.z = -d / 2 + 0.08;
  const armL = box(0.12, 0.5, d - 0.04, mat(color), 0.32);
  const armR = armL.clone();
  armL.position.x = -w / 2 + 0.06;
  armR.position.x = w / 2 - 0.06;
  const cushion_color = new THREE.Color(color).offsetHSL(0, -0.04, 0.08).getHex();
  const seat = box(w - 0.28, 0.1, d - 0.22, mat(cushion_color, { roughness: 0.9 }), 0.38);
  seat.position.z = 0.04;
  const cushions = Math.max(1, Math.round(w / 0.7));
  for (let i = 0; i < cushions; i++) {
    const cw = (w - 0.32) / cushions - 0.03;
    const cushion = box(cw, 0.08, d - 0.28, mat(cushion_color, { roughness: 0.92 }), 0.46);
    cushion.position.set(-w / 2 + 0.16 + cw / 2 + i * (cw + 0.03), 0.46, 0.02);
    g.add(cushion);
  }
  g.add(back, armL, armR, seat);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const lg = box(0.04, 0.08, 0.04, mat(0x3a3128), 0.04);
      lg.position.set(sx * (w / 2 - 0.08), 0.04, sz * (d / 2 - 0.08));
      g.add(lg);
    }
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
      lg.position.set(sx * (w / 2 - 0.05), 0.225, sz * (d / 2 - 0.05));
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
      lg.position.set(sx * w * 0.28, h / 2, sz * d * 0.28);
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
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, h * 0.42, 8), mat(0x3f6a38));
  stem.position.y = h * 0.38;
  g.add(stem);
  for (let i = 0; i < 9; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(w * 0.2, 10, 8), mat(color, { roughness: 0.85 }));
    const a = i * 0.7;
    leaf.position.set(Math.cos(a) * w * 0.2, h * 0.48 + (i % 4) * 0.07, Math.sin(a) * w * 0.2);
    leaf.scale.set(1.15, 0.55, 0.85);
    leaf.rotation.y = a;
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
  handle.position.set(w / 2, h * 0.6, d / 2);
  g.add(handle);
  return g;
}

function crate(w: number, h: number, d: number, color: number) {
  const g = new THREE.Group();
  g.add(box(w, h * 0.78, d, mat(color), h * 0.39));
  const lid = box(w + 0.02, h * 0.16, d + 0.02, mat(new THREE.Color(color).offsetHSL(0, 0, -0.08).getHex()), h * 0.86);
  g.add(lid);
  const band = box(w * 0.18, h * 0.82, d + 0.01, mat(0x6d3a28), h * 0.42);
  g.add(band);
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
      o.castShadow = true;
      o.receiveShadow = true;
      o.userData.furnitureId = f.id;
    }
  });
  return g;
}
