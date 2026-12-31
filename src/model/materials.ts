import type { FloorMaterial } from './types';

export interface FloorPreset {
  id: FloorMaterial;
  color: string;
  roughness: number;
}

export const FLOOR_PRESETS: FloorPreset[] = [
  { id: 'parkett', color: '#c4a574', roughness: 0.62 },
  { id: 'laminat', color: '#d7c4a4', roughness: 0.55 },
  { id: 'fliesen', color: '#d5dbe0', roughness: 0.32 },
  { id: 'teppich', color: '#b7a394', roughness: 0.95 },
  { id: 'beton', color: '#9b9b97', roughness: 0.88 },
  { id: 'vinyl', color: '#cfc6b8', roughness: 0.48 },
  { id: 'farbe', color: '#c9c3b6', roughness: 0.85 },
];

export const WALL_PRESETS = [
  '#efeae0',
  '#f7f4ee',
  '#e7eef2',
  '#e7efe6',
  '#f3e6dc',
  '#d9dde3',
  '#cfd6c8',
];

export function floor_preset(id: FloorMaterial | undefined): FloorPreset {
  return FLOOR_PRESETS.find((p) => p.id === id) ?? FLOOR_PRESETS[FLOOR_PRESETS.length - 1];
}
