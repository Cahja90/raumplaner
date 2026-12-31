import { describe, expect, it } from 'vitest';
import { vorlage } from '../src/demo/vorlagen';
import { jpeg_pdf } from '../src/export/pdf';
import { plan_area_m2, room_area_m2 } from '../src/model/geometry';
import { planFromJson, planToJson } from '../src/model/serialize';

describe('upgrade', () => {
  it('computes room area in square metres', () => {
    const verts = [
      { x: 0, y: 0 },
      { x: 400, y: 0 },
      { x: 400, y: 300 },
      { x: 0, y: 300 },
    ];
    expect(room_area_m2(verts)).toBeCloseTo(12, 5);
    expect(plan_area_m2([{ vertices: verts }])).toBeCloseTo(12, 5);
  });

  it('keeps template openings and furniture through JSON', () => {
    const plan = vorlage('wohnung');
    const again = planFromJson(planToJson(plan));
    expect(again.rooms.length).toBe(5);
    expect(again.furniture.length).toBeGreaterThan(5);
    expect(again.rooms[0].floorMaterial).toBe('parkett');
  });

  it('writes a PDF header', async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const blob = jpeg_pdf(jpeg, 10, 10, 'Plan', ['12 m2']);
    const text = await blob.text();
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text.includes('%%EOF')).toBe(true);
  });
});
