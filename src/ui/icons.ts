/** einheitliche strich-icons im stil von lucide. */

const PATHS: Record<string, string> = {
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8"/><path d="M12 17h.01"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
  fit: '<path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  rooms: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
  sofa: '<path d="M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3"/><path d="M3 13a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4H3Z"/><path d="M6 17v2M18 17v2"/>',
  bed: '<path d="M3 18V8"/><path d="M3 12h18v6"/><path d="M7 12V9h5v3"/>',
  box: '<path d="M3 8 12 3l9 5-9 5Z"/><path d="M3 8v8l9 5 9-5V8"/>',
  bath: '<path d="M4 12h16v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z"/><path d="M7 12V7a2 2 0 0 1 4 0"/>',
  kitchen: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M9 4v6"/>',
  desk: '<path d="M4 10h16v3H4Z"/><path d="M6 13v7M18 13v7"/>',
  plant: '<path d="M12 21V11"/><path d="M12 13c-4 0-6-3-6-6 4 0 6 2 6 6Z"/><path d="M12 12c4 0 6-3 6-6-4 0-6 2-6 6Z"/>',
  lamp: '<path d="M9 18h6"/><path d="M12 18v3"/><path d="M8 10a4 4 0 0 1 8 0c0 3-2 4-2 6h-4c0-2-2-3-2-6Z"/>',
  door: '<path d="M5 21V4h10v17"/><path d="M15 12h.01"/><path d="M5 21h14"/>',
  window: '<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M12 4v16M4 12h16"/>',
  ruler: '<path d="M4 16 16 4l4 4L8 20Z"/><path d="m8 12 2 2M11 9l2 2"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M7 7l1 13h8l1-13"/>',
  select: '<path d="M5 4v16l4-4 3 6 2-1-3-6h6Z"/>',
  walk: '<circle cx="12" cy="5" r="2"/><path d="M9 21l2-6 2 2 2 4"/><path d="M8 12l3-3 3 2 3-1"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  up: '<path d="m6 14 6-6 6 6"/>',
  down: '<path d="m6 10 6 6 6-6"/>',
  left: '<path d="m14 6-6 6 6 6"/>',
  right: '<path d="m10 6 6 6-6 6"/>',
  chair: '<path d="M6 10V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4"/><path d="M5 10h14v5H5Z"/><path d="M7 15v5M17 15v5"/>',
  wardrobe: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M12 3v18M9 12h.01M15 12h.01"/>',
  shelf: '<path d="M5 4h14v16H5Z"/><path d="M5 9h14M5 14h14"/>',
  tv: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>',
  rug: '<rect x="4" y="6" width="16" height="12" rx="2"/><path d="M7 9h10M7 15h10"/>',
  fridge: '<rect x="7" y="3" width="10" height="18" rx="1.5"/><path d="M7 10h10M15 6.5v2M15 13v3"/>',
  toilet: '<path d="M7 4h7v5H7Z"/><path d="M6 9h10v3a5 5 0 0 1-5 5 5 5 0 0 1-5-5Z"/><path d="M9 17v3h6"/>',
  crate: '<path d="M4 8h16v11H4Z"/><path d="M4 8 7 4h10l3 4M9 12h6"/>',
  home: '<path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/>',
  spark: '<path d="M12 3v4M12 17v4M4.9 6.5l2.8 2.8M16.3 14.7l2.8 2.8M3 12h4M17 12h4M4.9 17.5l2.8-2.8M16.3 9.3l2.8-2.8"/>',
  save: '<path d="M5 4h11l3 3v13H5Z"/><path d="M8 4v6h8V4M8 20v-6h8v6"/>',
  share: '<circle cx="6" cy="12" r="2.2"/><circle cx="17" cy="6" r="2.2"/><circle cx="17" cy="18" r="2.2"/><path d="m8 11 7-4M8 13l7 4"/>',
  folder: '<path d="M3 7h6l2 2h10v10H3Z"/>',
  image: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.4"/><path d="m4 16 4.5-4.5 3 3L16 10l4 6"/>',
};

export function icon(name: string): string {
  const body = PATHS[name] ?? PATHS.box;
  return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}

export function kind_icon(kind: string | undefined): string {
  if (kind === 'sofa' || kind === 'armchair') return icon('sofa');
  if (kind === 'bed') return icon('bed');
  if (kind === 'chair' || kind === 'stool') return icon('chair');
  if (kind === 'toilet') return icon('toilet');
  if (kind === 'bathtub' || kind === 'shower' || kind === 'basin' || kind === 'sink') return icon('bath');
  if (kind === 'fridge') return icon('fridge');
  if (kind === 'desk' || kind === 'table' || kind === 'nightstand') return icon('desk');
  if (kind === 'plant') return icon('plant');
  if (kind === 'lamp') return icon('lamp');
  if (kind === 'wardrobe') return icon('wardrobe');
  if (kind === 'shelf') return icon('shelf');
  if (kind === 'tv') return icon('tv');
  if (kind === 'rug') return icon('rug');
  if (kind === 'crate') return icon('crate');
  if (kind === 'dresser') return icon('box');
  return icon('box');
}

export function cat_icon(category: string): string {
  if (category === 'sleep') return icon('bed');
  if (category === 'living') return icon('sofa');
  if (category === 'dining') return icon('desk');
  if (category === 'office') return icon('desk');
  if (category === 'kitchen') return icon('kitchen');
  if (category === 'bath') return icon('bath');
  if (category === 'decor') return icon('plant');
  return icon('wardrobe');
}

export function tpl_icon(id: string): string {
  if (id === 'schlafzimmer' || id === 'kinderzimmer') return icon('bed');
  if (id === 'kueche') return icon('kitchen');
  if (id === 'bad') return icon('bath');
  if (id === 'buero') return icon('desk');
  if (id === 'wohnung') return icon('home');
  return icon('sofa');
}
