export type Category =
  'storage' | 'sleep' | 'living' | 'dining' | 'office' | 'kitchen' | 'bath' | 'decor';

export interface CatalogItem {
  id: string;
  category: Category;
  /** i18n keys: catalog.<id> */
  w: number;
  d: number;
  h: number;
  color: string;
  /** Kind used by the 3D maker. */
  kind:
    | 'wardrobe'
    | 'dresser'
    | 'shelf'
    | 'bed'
    | 'sofa'
    | 'armchair'
    | 'table'
    | 'desk'
    | 'chair'
    | 'stool'
    | 'plant'
    | 'lamp'
    | 'rug'
    | 'tv'
    | 'fridge'
    | 'crate'
    | 'sink'
    | 'nightstand'
    | 'toilet'
    | 'bathtub'
    | 'shower'
    | 'basin';
}

export const CATALOG: CatalogItem[] = [
  // storage
  {
    id: 'wardrobe',
    category: 'storage',
    w: 100,
    d: 58,
    h: 200,
    color: '#c8a26b',
    kind: 'wardrobe',
  },
  {
    id: 'wardrobe-wide',
    category: 'storage',
    w: 160,
    d: 58,
    h: 200,
    color: '#d0b48a',
    kind: 'wardrobe',
  },
  { id: 'dresser', category: 'storage', w: 90, d: 45, h: 90, color: '#d8c4a0', kind: 'dresser' },
  { id: 'sideboard', category: 'storage', w: 140, d: 45, h: 80, color: '#bba07a', kind: 'dresser' },
  { id: 'shelf', category: 'storage', w: 80, d: 32, h: 180, color: '#cfc3b0', kind: 'shelf' },
  { id: 'shelf-low', category: 'storage', w: 80, d: 32, h: 90, color: '#cfc3b0', kind: 'shelf' },
  { id: 'cabinet', category: 'storage', w: 60, d: 40, h: 80, color: '#c4b49a', kind: 'wardrobe' },
  { id: 'crate', category: 'storage', w: 40, d: 30, h: 28, color: '#c4121a', kind: 'crate' },
  // sleep
  { id: 'bed-single', category: 'sleep', w: 90, d: 200, h: 50, color: '#d8d4cc', kind: 'bed' },
  { id: 'bed-double', category: 'sleep', w: 160, d: 200, h: 50, color: '#e0dcd4', kind: 'bed' },
  { id: 'bed-queen', category: 'sleep', w: 180, d: 200, h: 52, color: '#ddd6cc', kind: 'bed' },
  {
    id: 'nightstand',
    category: 'sleep',
    w: 45,
    d: 40,
    h: 50,
    color: '#c4a87a',
    kind: 'nightstand',
  },
  {
    id: 'wardrobe-sleep',
    category: 'sleep',
    w: 120,
    d: 58,
    h: 200,
    color: '#c8a26b',
    kind: 'wardrobe',
  },
  // living
  { id: 'sofa', category: 'living', w: 180, d: 85, h: 85, color: '#6b8cc8', kind: 'sofa' },
  { id: 'sofa-3', category: 'living', w: 220, d: 90, h: 85, color: '#5a7aaa', kind: 'sofa' },
  { id: 'armchair', category: 'living', w: 80, d: 80, h: 85, color: '#7a6a5a', kind: 'armchair' },
  { id: 'coffee-table', category: 'living', w: 100, d: 60, h: 42, color: '#c4a87a', kind: 'table' },
  { id: 'tv-stand', category: 'living', w: 140, d: 40, h: 50, color: '#3a3a3c', kind: 'dresser' },
  { id: 'tv', category: 'living', w: 110, d: 8, h: 65, color: '#1a1a1c', kind: 'tv' },
  { id: 'rug', category: 'living', w: 200, d: 140, h: 2, color: '#8a5a4a', kind: 'rug' },
  { id: 'floor-lamp', category: 'living', w: 30, d: 30, h: 160, color: '#d8d0c4', kind: 'lamp' },
  // dining
  { id: 'dining-table', category: 'dining', w: 140, d: 80, h: 75, color: '#c4a87a', kind: 'table' },
  {
    id: 'dining-table-round',
    category: 'dining',
    w: 110,
    d: 110,
    h: 75,
    color: '#c4a87a',
    kind: 'table',
  },
  { id: 'dining-chair', category: 'dining', w: 45, d: 48, h: 90, color: '#c8b8a0', kind: 'chair' },
  { id: 'bench', category: 'dining', w: 120, d: 35, h: 45, color: '#b89a70', kind: 'stool' },
  // office
  { id: 'desk', category: 'office', w: 120, d: 60, h: 75, color: '#c4b8a0', kind: 'desk' },
  { id: 'desk-wide', category: 'office', w: 160, d: 70, h: 75, color: '#c4b8a0', kind: 'desk' },
  { id: 'office-chair', category: 'office', w: 55, d: 55, h: 110, color: '#2a2a2e', kind: 'chair' },
  { id: 'bookshelf', category: 'office', w: 90, d: 32, h: 200, color: '#cfc3b0', kind: 'shelf' },
  { id: 'filing', category: 'office', w: 50, d: 45, h: 70, color: '#8a8a90', kind: 'dresser' },
  // kitchen
  { id: 'fridge', category: 'kitchen', w: 60, d: 60, h: 180, color: '#e8e8ea', kind: 'fridge' },
  {
    id: 'kitchen-base',
    category: 'kitchen',
    w: 80,
    d: 60,
    h: 90,
    color: '#eee8e0',
    kind: 'dresser',
  },
  { id: 'kitchen-sink', category: 'kitchen', w: 80, d: 60, h: 90, color: '#e0e0e4', kind: 'sink' },
  { id: 'stool-bar', category: 'kitchen', w: 40, d: 40, h: 75, color: '#2d8a5a', kind: 'stool' },
  // bath
  { id: 'toilet', category: 'bath', w: 40, d: 65, h: 80, color: '#f4f6f8', kind: 'toilet' },
  { id: 'washbasin', category: 'bath', w: 60, d: 45, h: 85, color: '#e8eef2', kind: 'basin' },
  { id: 'shower', category: 'bath', w: 90, d: 90, h: 200, color: '#d5e4ee', kind: 'shower' },
  { id: 'bathtub', category: 'bath', w: 170, d: 75, h: 55, color: '#f2f4f6', kind: 'bathtub' },
  { id: 'washer', category: 'bath', w: 60, d: 60, h: 85, color: '#e6e8ea', kind: 'fridge' },
  // decor
  { id: 'plant', category: 'decor', w: 30, d: 30, h: 80, color: '#3d8a3a', kind: 'plant' },
  { id: 'plant-small', category: 'decor', w: 22, d: 22, h: 40, color: '#3d8a3a', kind: 'plant' },
  { id: 'lamp-table', category: 'decor', w: 20, d: 20, h: 45, color: '#f0e8d0', kind: 'lamp' },
  { id: 'side-table', category: 'decor', w: 45, d: 45, h: 50, color: '#c4a87a', kind: 'table' },
];

export const CATEGORIES: Category[] = [
  'storage',
  'sleep',
  'living',
  'dining',
  'office',
  'kitchen',
  'bath',
  'decor',
];

export function catalogById(id: string): CatalogItem | undefined {
  return CATALOG.find((c) => c.id === id);
}
