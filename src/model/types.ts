/** Plan units are centimetres. Y in the plan is depth (Z in 3D). */

export type OpeningType = 'door' | 'window';

export type FloorMaterial =
  'parkett' | 'laminat' | 'fliesen' | 'teppich' | 'beton' | 'vinyl' | 'farbe';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Opening {
  id: string;
  type: OpeningType;
  /** Index of the start vertex of the wall edge. */
  edge: number;
  /** Distance along the edge from the start vertex, in cm. */
  offset: number;
  width: number;
  height: number;
  /** Sill height in cm (0 for doors). */
  sill: number;
  /** Door swing: 1 or -1. Windows ignore this. */
  swing?: 1 | -1;
}

export interface Room {
  id: string;
  name: string;
  /** Wall / ceiling height in cm. */
  height: number;
  wallThickness: number;
  /** Closed polygon, typically counter-clockwise, in cm. */
  vertices: Vec2[];
  openings: Opening[];
  floorColor: string;
  wallColor: string;
  /** Optional covering; older plans only have floorColor. */
  floorMaterial?: FloorMaterial;
}

export interface Furniture {
  id: string;
  catalogId: string;
  name: string;
  /** Centre on the floor, cm. */
  x: number;
  y: number;
  /** Rotation in degrees, around vertical axis. */
  rot: number;
  w: number;
  d: number;
  h: number;
  color: string;
}

export interface Plan {
  version: 1;
  unit: 'cm';
  name: string;
  rooms: Room[];
  furniture: Furniture[];
}

export const GRID_CM = 10;
export const DEFAULT_HEIGHT = 250;
export const DEFAULT_WALL = 12;
export const DEFAULT_DOOR = { width: 90, height: 200, sill: 0 };
export const DEFAULT_WINDOW = { width: 120, height: 120, sill: 90 };

export function newId(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function emptyPlan(name = 'Untitled'): Plan {
  return { version: 1, unit: 'cm', name, rooms: [], furniture: [] };
}

export function clonePlan(plan: Plan): Plan {
  try {
    if (typeof structuredClone === 'function') return structuredClone(plan);
  } catch {
    /* ignore and fall back */
  }
  return JSON.parse(JSON.stringify(plan)) as Plan;
}
