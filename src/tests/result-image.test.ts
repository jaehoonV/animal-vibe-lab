import { describe, expect, it } from 'vitest';
import { cropAroundFace, faceBounds } from '../lib/result-image';

describe('result image framing', () => {
  it('finds face bounds and ignores invalid points', () => {
    const box = faceBounds([{ x: 0.2, y: 0.3 }, { x: NaN, y: 0 }, { x: 0.5, y: 0.7 }])!;
    expect(box.x).toBe(0.2); expect(box.y).toBe(0.3); expect(box.width).toBeCloseTo(0.3); expect(box.height).toBeCloseTo(0.4);
    expect(faceBounds([])).toBeNull();
  });
  it.each([
    ['wide photo, face at the right edge', 1280, 720, { x: 0.82, y: 0.3, width: 0.15, height: 0.35 }],
    ['tall photo, face at the top', 720, 1280, { x: 0.3, y: 0, width: 0.4, height: 0.25 }],
    ['face filling the photo', 600, 800, { x: 0.02, y: 0.02, width: 0.96, height: 0.96 }],
    ['tiny face', 1280, 960, { x: 0.1, y: 0.8, width: 0.05, height: 0.08 }],
  ])('keeps the aspect, stays inside and contains the face centre: %s', (_, width, height, face) => {
    const crop = cropAroundFace(width, height, 0.75, face);
    expect(crop.width / crop.height).toBeCloseTo(0.75);
    expect(crop.x).toBeGreaterThanOrEqual(0); expect(crop.y).toBeGreaterThanOrEqual(0);
    expect(crop.x + crop.width).toBeLessThanOrEqual(width + 1e-6); expect(crop.y + crop.height).toBeLessThanOrEqual(height + 1e-6);
    const x = (face.x + face.width / 2) * width, y = (face.y + face.height / 2) * height;
    expect(x).toBeGreaterThan(crop.x); expect(x).toBeLessThan(crop.x + crop.width);
    expect(y).toBeGreaterThan(crop.y); expect(y).toBeLessThan(crop.y + crop.height);
  });
  it('centres the crop when no face is given', () => { expect(cropAroundFace(1000, 750, 1, null)).toEqual({ x: 125, y: 0, width: 750, height: 750 }); });
});
