import { describe, expect, it } from 'vitest';
import { beispielraum } from '../src/demo/beispielraum';
import { History } from '../src/model/history';
import { planFromHash, planFromJson, planToHash, planToJson } from '../src/model/serialize';

describe('serialize', () => {
  it('round-trips a plan through JSON', () => {
    const p = beispielraum();
    const q = planFromJson(planToJson(p));
    expect(q.rooms).toHaveLength(2);
    expect(q.furniture.length).toBe(p.furniture.length);
    expect(q.rooms[0].openings.some((o) => o.type === 'window')).toBe(true);
  });

  it('round-trips a plan through a URL hash', () => {
    const p = beispielraum();
    const hash = planToHash(p);
    expect(hash.startsWith('#p=')).toBe(true);
    const q = planFromHash(hash);
    expect(q?.name).toBe(p.name);
    expect(q?.rooms[1].vertices).toEqual(p.rooms[1].vertices);
  });

  it('undoes and redoes snapshots', () => {
    const h = new History();
    const a = beispielraum();
    h.push(a);
    const b = { ...a, name: 'changed' };
    const undone = h.undo(b);
    expect(undone?.name).toBe(a.name);
    const redone = h.redo(undone!);
    expect(redone?.name).toBe('changed');
  });
});
