import { describe, expect, it } from 'vitest';
import {
  dist,
  furnitureCollides,
  pointInPolygon,
  polygonArea,
  projectOnSegment,
  setEdgeLength,
  snap,
  snapPoint,
} from '../src/model/geometry';
import type { Furniture } from '../src/model/types';

describe('geometry', () => {
  it('snaps to a 10 cm grid', () => {
    expect(snap(14)).toBe(10);
    expect(snap(16)).toBe(20);
    expect(snapPoint({ x: 24, y: 6 })).toEqual({ x: 20, y: 10 });
  });

  it('projects onto a segment', () => {
    const r = projectOnSegment({ x: 5, y: 10 }, { x: 0, y: 0 }, { x: 10, y: 0 });
    expect(r.point).toEqual({ x: 5, y: 0 });
    expect(r.t).toBe(0.5);
    expect(r.dist).toBe(10);
  });

  it('detects points inside a rectangle', () => {
    const v = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 80 },
      { x: 0, y: 80 },
    ];
    expect(pointInPolygon({ x: 50, y: 40 }, v)).toBe(true);
    expect(pointInPolygon({ x: 150, y: 40 }, v)).toBe(false);
    expect(polygonArea(v)).toBe(8000);
  });

  it('sets an edge length while keeping the start vertex', () => {
    const v = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 80 },
      { x: 0, y: 80 },
    ];
    const n = setEdgeLength(v, 0, 250);
    expect(n[0]).toEqual({ x: 0, y: 0 });
    expect(dist(n[0], n[1])).toBe(250);
  });

  it('detects furniture collisions', () => {
    const a: Furniture = {
      id: 'a',
      catalogId: 'desk',
      name: '',
      x: 0,
      y: 0,
      rot: 0,
      w: 100,
      d: 60,
      h: 75,
      color: '#000',
    };
    const b = { ...a, id: 'b', x: 30 };
    const c = { ...a, id: 'c', x: 200 };
    expect(furnitureCollides(a, b)).toBe(true);
    expect(furnitureCollides(a, c)).toBe(false);
  });
});
