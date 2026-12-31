import type { VorlageId } from '../demo/vorlagen';

/** kleine grundriss-skizze fuer die vorlagenkarten. */
export function tpl_preview(id: VorlageId): string {
  const body = PREVIEWS[id] ?? PREVIEWS.wohnzimmer;
  return `<svg class="tpl-svg" viewBox="0 0 120 78" aria-hidden="true">${body}</svg>`;
}

const WALL = '#3f3933';
const FLOOR = '#e7d3b0';
const WOOD = '#c4a574';
const SOFT = '#f7f1e8';

const PREVIEWS: Record<VorlageId, string> = {
  wohnzimmer: `
    <rect x="8" y="8" width="104" height="62" rx="3" fill="${FLOOR}" stroke="${WALL}" stroke-width="4"/>
    <rect x="16" y="16" width="42" height="16" rx="3" fill="#b23a3a"/>
    <rect x="18" y="20" width="38" height="8" rx="2" fill="#d26565"/>
    <rect x="28" y="40" width="28" height="16" rx="2" fill="${WOOD}"/>
    <circle cx="92" cy="22" r="7" fill="#3f8a4c"/>
    <rect x="78" y="48" width="22" height="12" rx="2" fill="#6b5344"/>`,
  schlafzimmer: `
    <rect x="8" y="8" width="104" height="62" rx="3" fill="${FLOOR}" stroke="${WALL}" stroke-width="4"/>
    <rect x="34" y="16" width="52" height="42" rx="3" fill="${SOFT}" stroke="#8d8174" stroke-width="1.5"/>
    <rect x="38" y="20" width="20" height="10" rx="2" fill="#fff"/>
    <rect x="62" y="20" width="20" height="10" rx="2" fill="#fff"/>
    <rect x="16" y="18" width="12" height="12" rx="2" fill="${WOOD}"/>
    <rect x="92" y="18" width="12" height="12" rx="2" fill="${WOOD}"/>`,
  kueche: `
    <rect x="8" y="8" width="104" height="62" rx="3" fill="#e4ddd2" stroke="${WALL}" stroke-width="4"/>
    <rect x="14" y="14" width="92" height="14" rx="2" fill="#d9c3a4"/>
    <rect x="14" y="32" width="14" height="30" rx="2" fill="#d9c3a4"/>
    <circle cx="28" cy="21" r="3.5" fill="#9aa3aa"/>
    <rect x="48" y="40" width="28" height="16" rx="2" fill="${WOOD}"/>`,
  bad: `
    <rect x="8" y="8" width="104" height="62" rx="3" fill="#dfe7ea" stroke="${WALL}" stroke-width="4"/>
    <rect x="16" y="16" width="28" height="46" rx="6" fill="#f4f8fa" stroke="#8aa0aa" stroke-width="1.5"/>
    <ellipse cx="78" cy="28" rx="12" ry="10" fill="#f7fbfc" stroke="#8aa0aa" stroke-width="1.5"/>
    <rect x="68" y="48" width="28" height="12" rx="3" fill="#f7fbfc" stroke="#8aa0aa" stroke-width="1.5"/>`,
  buero: `
    <rect x="8" y="8" width="104" height="62" rx="3" fill="${FLOOR}" stroke="${WALL}" stroke-width="4"/>
    <rect x="18" y="18" width="48" height="22" rx="2" fill="${WOOD}"/>
    <rect x="30" y="44" width="18" height="14" rx="3" fill="#5c534c"/>
    <rect x="82" y="16" width="20" height="46" rx="2" fill="#8a6a45"/>
    <path d="M86 28h12M86 40h12M86 52h12" stroke="#f3efe8" stroke-width="1.5"/>`,
  kinderzimmer: `
    <rect x="8" y="8" width="104" height="62" rx="3" fill="#f0e2c8" stroke="${WALL}" stroke-width="4"/>
    <rect x="16" y="16" width="40" height="28" rx="3" fill="${SOFT}" stroke="#8d8174" stroke-width="1.5"/>
    <rect x="68" y="18" width="28" height="18" rx="2" fill="#7aa0c4"/>
    <circle cx="78" cy="52" r="8" fill="#e0b15a"/>
    <rect x="20" y="50" width="22" height="10" rx="2" fill="#c9846a"/>`,
  wohnung: `
    <rect x="8" y="8" width="70" height="62" rx="3" fill="${FLOOR}" stroke="${WALL}" stroke-width="4"/>
    <rect x="78" y="28" width="34" height="42" rx="3" fill="#efe4d2" stroke="${WALL}" stroke-width="4"/>
    <rect x="16" y="16" width="28" height="12" rx="2" fill="#b23a3a"/>
    <rect x="18" y="40" width="22" height="16" rx="2" fill="${WOOD}"/>
    <rect x="86" y="40" width="16" height="20" rx="2" fill="${SOFT}" stroke="#8d8174"/>`,
};
