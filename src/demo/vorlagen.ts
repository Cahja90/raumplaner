import { DEFAULT_DOOR, DEFAULT_WINDOW, type Furniture, type Plan, type Room } from '../model/types';
import { rectVertices } from '../model/geometry';

function room(
  id: string,
  name: string,
  x: number,
  y: number,
  w: number,
  d: number,
  floor: string,
  wall: string,
  material: Room['floorMaterial'],
  openings: Room['openings'] = [],
): Room {
  return {
    id,
    name,
    height: 250,
    wallThickness: 12,
    vertices: rectVertices(x, y, w, d),
    openings,
    floorColor: floor,
    wallColor: wall,
    floorMaterial: material,
  };
}

function item(
  id: string,
  catalogId: string,
  x: number,
  y: number,
  w: number,
  d: number,
  h: number,
  color: string,
  rot = 0,
): Furniture {
  return { id, catalogId, name: '', x, y, rot, w, d, h, color };
}

export function raum_nach_mass(opts: {
  name: string;
  w: number;
  d: number;
  height: number;
  wall: string;
  floor: string;
  material: Room['floorMaterial'];
  door: boolean;
  window: boolean;
}): Plan {
  const openings: Room['openings'] = [];
  if (opts.door) {
    openings.push({
      id: 'door_1',
      type: 'door',
      edge: 0,
      offset: Math.max(20, opts.w / 2 - DEFAULT_DOOR.width / 2),
      width: DEFAULT_DOOR.width,
      height: DEFAULT_DOOR.height,
      sill: 0,
      swing: 1,
    });
  }
  if (opts.window) {
    openings.push({
      id: 'win_1',
      type: 'window',
      edge: 2,
      offset: Math.max(20, opts.w / 2 - DEFAULT_WINDOW.width / 2),
      width: Math.min(DEFAULT_WINDOW.width, opts.w - 40),
      height: DEFAULT_WINDOW.height,
      sill: DEFAULT_WINDOW.sill,
    });
  }
  return {
    version: 1,
    unit: 'cm',
    name: opts.name,
    rooms: [
      {
        ...room(
          'room_1',
          opts.name,
          0,
          0,
          opts.w,
          opts.d,
          opts.floor,
          opts.wall,
          opts.material,
          openings,
        ),
        height: opts.height,
      },
    ],
    furniture: [],
  };
}

export type VorlageId =
  'wohnzimmer' | 'schlafzimmer' | 'kueche' | 'bad' | 'buero' | 'kinderzimmer' | 'wohnung';

export function vorlage(id: VorlageId): Plan {
  if (id === 'wohnzimmer') {
    return {
      version: 1,
      unit: 'cm',
      name: 'Wohnzimmer',
      rooms: [
        room('r1', 'Wohnzimmer', 0, 0, 520, 400, '#c4a574', '#f4efe6', 'parkett', [
          {
            id: 'd1',
            type: 'door',
            edge: 0,
            offset: 40,
            width: 90,
            height: 200,
            sill: 0,
            swing: 1,
          },
          { id: 'w1', type: 'window', edge: 2, offset: 160, width: 180, height: 140, sill: 90 },
        ]),
      ],
      furniture: [
        item('f1', 'sofa-3', 260, 70, 220, 90, 85, '#5a7aaa'),
        item('f2', 'coffee-table', 260, 190, 100, 60, 42, '#c4a87a'),
        item('f3', 'tv-stand', 260, 360, 140, 40, 50, '#3a3a3c'),
        item('f4', 'tv', 260, 372, 110, 8, 65, '#1a1a1c'),
        item('f5', 'rug', 260, 190, 220, 160, 2, '#8a5a4a'),
        item('f6', 'armchair', 80, 200, 80, 80, 85, '#7a6a5a', 20),
        item('f7', 'floor-lamp', 40, 40, 30, 30, 160, '#d8d0c4'),
        item('f8', 'plant', 480, 40, 30, 30, 80, '#3d8a3a'),
      ],
    };
  }
  if (id === 'schlafzimmer') {
    return {
      version: 1,
      unit: 'cm',
      name: 'Schlafzimmer',
      rooms: [
        room('r1', 'Schlafzimmer', 0, 0, 400, 360, '#c4a574', '#f7f1ea', 'parkett', [
          {
            id: 'd1',
            type: 'door',
            edge: 3,
            offset: 30,
            width: 90,
            height: 200,
            sill: 0,
            swing: -1,
          },
          { id: 'w1', type: 'window', edge: 1, offset: 110, width: 140, height: 130, sill: 90 },
        ]),
      ],
      furniture: [
        item('f1', 'bed-queen', 200, 130, 180, 200, 52, '#ddd6cc'),
        item('f2', 'nightstand', 80, 50, 45, 40, 50, '#c4a87a'),
        item('f3', 'nightstand', 320, 50, 45, 40, 50, '#c4a87a'),
        item('f4', 'wardrobe', 70, 320, 120, 58, 200, '#c8a26b'),
        item('f5', 'dresser', 300, 320, 90, 45, 90, '#d8c4a0'),
      ],
    };
  }
  if (id === 'kueche') {
    return {
      version: 1,
      unit: 'cm',
      name: 'Küche',
      rooms: [
        room('r1', 'Küche', 0, 0, 360, 300, '#d5dbe0', '#f4f6f7', 'fliesen', [
          {
            id: 'd1',
            type: 'door',
            edge: 0,
            offset: 20,
            width: 80,
            height: 200,
            sill: 0,
            swing: 1,
          },
          { id: 'w1', type: 'window', edge: 2, offset: 120, width: 120, height: 120, sill: 100 },
        ]),
      ],
      furniture: [
        item('f1', 'fridge', 40, 40, 60, 60, 180, '#e8e8ea'),
        item('f2', 'kitchen-base', 120, 40, 80, 60, 90, '#eee8e0'),
        item('f3', 'kitchen-sink', 200, 40, 80, 60, 90, '#e0e0e4'),
        item('f4', 'kitchen-base', 280, 40, 80, 60, 90, '#eee8e0'),
        item('f5', 'dining-table', 180, 190, 120, 80, 75, '#c4a87a'),
        item('f6', 'dining-chair', 180, 130, 45, 48, 90, '#c8b8a0'),
        item('f7', 'dining-chair', 180, 250, 45, 48, 90, '#c8b8a0', 180),
      ],
    };
  }
  if (id === 'bad') {
    return {
      version: 1,
      unit: 'cm',
      name: 'Bad',
      rooms: [
        room('r1', 'Bad', 0, 0, 240, 220, '#d5dbe0', '#eef3f5', 'fliesen', [
          {
            id: 'd1',
            type: 'door',
            edge: 0,
            offset: 20,
            width: 80,
            height: 200,
            sill: 0,
            swing: 1,
          },
          { id: 'w1', type: 'window', edge: 2, offset: 80, width: 70, height: 60, sill: 140 },
        ]),
      ],
      furniture: [
        item('f1', 'bathtub', 90, 185, 170, 70, 55, '#f2f4f6'),
        item('f2', 'toilet', 40, 50, 40, 65, 80, '#f4f6f8'),
        item('f3', 'washbasin', 120, 40, 60, 45, 85, '#e8eef2'),
        item('f4', 'shower', 200, 70, 80, 80, 200, '#d5e4ee'),
      ],
    };
  }
  if (id === 'buero') {
    return {
      version: 1,
      unit: 'cm',
      name: 'Büro',
      rooms: [
        room('r1', 'Büro', 0, 0, 340, 300, '#d7c4a4', '#f3f0ea', 'laminat', [
          {
            id: 'd1',
            type: 'door',
            edge: 3,
            offset: 24,
            width: 90,
            height: 200,
            sill: 0,
            swing: 1,
          },
          { id: 'w1', type: 'window', edge: 1, offset: 80, width: 140, height: 130, sill: 90 },
        ]),
      ],
      furniture: [
        item('f1', 'desk-wide', 170, 250, 160, 70, 75, '#c4b8a0'),
        item('f2', 'office-chair', 170, 180, 55, 55, 110, '#2a2a2e'),
        item('f3', 'bookshelf', 40, 150, 90, 32, 200, '#cfc3b0', 90),
        item('f4', 'filing', 300, 40, 50, 45, 70, '#8a8a90'),
        item('f5', 'plant-small', 40, 40, 22, 22, 40, '#3d8a3a'),
      ],
    };
  }
  if (id === 'kinderzimmer') {
    return {
      version: 1,
      unit: 'cm',
      name: 'Kinderzimmer',
      rooms: [
        room('r1', 'Kinderzimmer', 0, 0, 360, 320, '#b7a394', '#f6efe4', 'teppich', [
          {
            id: 'd1',
            type: 'door',
            edge: 0,
            offset: 30,
            width: 80,
            height: 200,
            sill: 0,
            swing: 1,
          },
          { id: 'w1', type: 'window', edge: 2, offset: 110, width: 120, height: 120, sill: 90 },
        ]),
      ],
      furniture: [
        item('f1', 'bed-single', 60, 120, 90, 200, 50, '#d8d4cc', 90),
        item('f2', 'desk', 250, 270, 120, 60, 75, '#c4b8a0'),
        item('f3', 'office-chair', 250, 210, 55, 55, 110, '#3d6ea8'),
        item('f4', 'wardrobe', 300, 50, 100, 58, 200, '#d0b48a'),
        item('f5', 'shelf-low', 80, 290, 80, 32, 90, '#cfc3b0'),
        item('f6', 'rug', 180, 140, 140, 100, 2, '#7a9a78'),
      ],
    };
  }
  return {
    version: 1,
    unit: 'cm',
    name: 'Wohnung',
    rooms: [
      room('wohn', 'Wohnen', 0, 0, 480, 380, '#c4a574', '#f4efe6', 'parkett', [
        { id: 'dw', type: 'door', edge: 3, offset: 40, width: 90, height: 200, sill: 0, swing: 1 },
        { id: 'ww', type: 'window', edge: 1, offset: 120, width: 160, height: 140, sill: 90 },
      ]),
      room('schlaf', 'Schlafen', 480, 0, 360, 380, '#c4a574', '#f7f1ea', 'parkett', [
        { id: 'ds', type: 'door', edge: 3, offset: 30, width: 80, height: 200, sill: 0, swing: -1 },
        { id: 'ws', type: 'window', edge: 1, offset: 110, width: 140, height: 130, sill: 90 },
      ]),
      room('kueche', 'Küche', 0, 380, 300, 260, '#d5dbe0', '#f4f6f7', 'fliesen', [
        { id: 'dk', type: 'door', edge: 2, offset: 30, width: 80, height: 200, sill: 0, swing: 1 },
        { id: 'wk', type: 'window', edge: 0, offset: 90, width: 110, height: 110, sill: 100 },
      ]),
      room('bad', 'Bad', 300, 380, 220, 260, '#d5dbe0', '#eef3f5', 'fliesen', [
        { id: 'db', type: 'door', edge: 2, offset: 20, width: 70, height: 200, sill: 0, swing: 1 },
      ]),
      room('flur', 'Flur', 520, 380, 320, 260, '#cfc6b8', '#f3f0ea', 'vinyl', [
        { id: 'df', type: 'door', edge: 1, offset: 80, width: 90, height: 210, sill: 0, swing: 1 },
      ]),
    ],
    furniture: [
      item('a1', 'sofa', 180, 80, 180, 85, 85, '#6b8cc8'),
      item('a2', 'coffee-table', 180, 190, 100, 60, 42, '#c4a87a'),
      item('a3', 'tv-stand', 180, 340, 140, 40, 50, '#3a3a3c'),
      item('a4', 'bed-double', 660, 140, 160, 200, 50, '#e0dcd4'),
      item('a5', 'wardrobe', 800, 40, 100, 58, 200, '#c8a26b'),
      item('a6', 'fridge', 40, 420, 60, 60, 180, '#e8e8ea'),
      item('a7', 'kitchen-sink', 140, 420, 80, 60, 90, '#e0e0e4'),
      item('a8', 'dining-table', 150, 540, 120, 70, 75, '#c4a87a'),
      item('a9', 'toilet', 340, 430, 40, 65, 80, '#f4f6f8'),
      item('a10', 'shower', 470, 560, 80, 80, 200, '#d5e4ee'),
      item('a11', 'washbasin', 400, 420, 60, 45, 85, '#e8eef2'),
    ],
  };
}

export const VORLAGEN: { id: VorlageId; key: string }[] = [
  { id: 'wohnzimmer', key: 'tplLiving' },
  { id: 'schlafzimmer', key: 'tplSleep' },
  { id: 'kueche', key: 'tplKitchen' },
  { id: 'bad', key: 'tplBath' },
  { id: 'buero', key: 'tplOffice' },
  { id: 'kinderzimmer', key: 'tplKids' },
  { id: 'wohnung', key: 'tplFlat' },
];
