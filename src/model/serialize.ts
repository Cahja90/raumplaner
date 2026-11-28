import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import { emptyPlan, type Furniture, type Opening, type Plan, type Room, type Vec2 } from './types';

function isVec2(v: unknown): v is Vec2 {
  return (
    !!v &&
    typeof v === 'object' &&
    typeof (v as Vec2).x === 'number' &&
    typeof (v as Vec2).y === 'number'
  );
}

function isOpening(o: unknown): o is Opening {
  if (!o || typeof o !== 'object') return false;
  const x = o as Opening;
  return (
    typeof x.id === 'string' &&
    (x.type === 'door' || x.type === 'window') &&
    typeof x.edge === 'number' &&
    typeof x.offset === 'number' &&
    typeof x.width === 'number'
  );
}

function isRoom(r: unknown): r is Room {
  if (!r || typeof r !== 'object') return false;
  const x = r as Room;
  return (
    typeof x.id === 'string' &&
    Array.isArray(x.vertices) &&
    x.vertices.every(isVec2) &&
    x.vertices.length >= 3 &&
    Array.isArray(x.openings) &&
    x.openings.every(isOpening)
  );
}

function isFurniture(f: unknown): f is Furniture {
  if (!f || typeof f !== 'object') return false;
  const x = f as Furniture;
  return typeof x.id === 'string' && typeof x.catalogId === 'string' && typeof x.x === 'number';
}

export function parsePlan(data: unknown): Plan {
  if (!data || typeof data !== 'object') throw new Error('Invalid plan');
  const p = data as Plan;
  if (p.version !== 1) throw new Error('Unsupported plan version');
  if (!Array.isArray(p.rooms) || !p.rooms.every(isRoom)) throw new Error('Invalid rooms');
  if (!Array.isArray(p.furniture) || !p.furniture.every(isFurniture))
    throw new Error('Invalid furniture');
  return {
    version: 1,
    unit: 'cm',
    name: typeof p.name === 'string' ? p.name : 'Untitled',
    rooms: p.rooms,
    furniture: p.furniture,
  };
}

export function planToJson(plan: Plan): string {
  return JSON.stringify(plan, null, 2);
}

export function planFromJson(text: string): Plan {
  return parsePlan(JSON.parse(text));
}

export function planToHash(plan: Plan): string {
  const packed = compressToEncodedURIComponent(JSON.stringify(plan));
  return `#p=${packed}`;
}

export function planFromHash(hash: string): Plan | null {
  const m = hash.match(/[#&]p=([^&]+)/);
  if (!m) return null;
  try {
    const json = decompressFromEncodedURIComponent(m[1]);
    if (!json) return null;
    return planFromJson(json);
  } catch {
    return null;
  }
}

export function planFromUrl(
  url = typeof location !== 'undefined' ? location.href : '',
): Plan | null {
  try {
    const u = new URL(url, 'http://local.invalid');
    if (u.searchParams.get('demo') === 'beispielraum') return null; // caller loads demo
    return planFromHash(u.hash) ?? planFromHash(u.search);
  } catch {
    return null;
  }
}

export { emptyPlan };
