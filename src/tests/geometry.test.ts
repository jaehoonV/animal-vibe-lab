import { describe, expect, it } from 'vitest';
import { degrees, distance, measureFace, rotatePoint, safeRatio } from '../lib/geometry';
import { syntheticFace } from './fixtures';

describe('geometry and roll correction', () => {
  it('measures known angles and ratios in a non-square image', () => {
    const result = measureFace(syntheticFace(), 200, 300);
    expect(result.roll).toBeCloseTo(0);
    expect(result.eyeTilt).toBeCloseTo(0);
    expect(result.eyeAspect).toBeCloseTo(0.3);
    expect(result.faceAspect).toBeCloseTo(1.4);
    expect(result.jawRatio).toBeCloseTo(0.76);
    expect(result.mouthRatio).toBeCloseTo(0.36);
    expect(result.eyeSpacing).toBeCloseTo(0.36);
  });
  it.each([-35, -15, 18, 40])('recovers invariant ratios after a %s degree head rotation', (angle) => {
    const origin = { x: 50, y: 65 };
    const transformed = syntheticFace().map((point) => {
      const rotated = rotatePoint({ x: point.x * 200, y: point.y * 300 }, origin, angle * Math.PI / 180);
      return { x: (rotated.x + 40) / 400, y: (rotated.y + 55) / 500 };
    });
    const result = measureFace(transformed, 400, 500);
    expect(result.roll).toBeCloseTo(angle, 7);
    expect(result.eyeTilt).toBeCloseTo(0, 7);
    expect(result.eyeAspect).toBeCloseTo(0.3, 7);
    expect(result.faceAspect).toBeCloseTo(1.4, 7);
    expect(result.jawRatio).toBeCloseTo(0.76, 7);
  });
  it('detects upward outer corners with a positive angle', () => {
    const face = syntheticFace();
    face[33].y -= 3 / 300;
    face[263].y -= 3 / 300;
    expect(measureFace(face, 200, 300).eyeTilt).toBeCloseTo(degrees(Math.atan2(3, 20)), 7);
  });
  it('preserves ratios under uniform scaling', () => {
    const a = measureFace(syntheticFace(), 200, 300);
    const b = measureFace(syntheticFace(), 800, 1200);
    expect(b).toEqual(a);
  });
  it('handles fundamental distances and rotations', () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    const rotated = rotatePoint({ x: 1, y: 0 }, { x: 0, y: 0 }, Math.PI / 2);
    expect(rotated.x).toBeCloseTo(0);
    expect(rotated.y).toBeCloseTo(1);
  });
  it.each([0, 1e-12, NaN, Infinity])('does not divide by invalid denominator %s', (denominator) => {
    expect(safeRatio(1, denominator)).toBe(0);
  });
  it('rejects missing, non-finite, and collapsed anatomy', () => {
    expect(() => measureFace([], 200, 300)).toThrow();
    const invalid = syntheticFace(); invalid[33].x = NaN;
    expect(() => measureFace(invalid, 200, 300)).toThrow();
    expect(() => measureFace(syntheticFace(), 0, 300)).toThrow();
    expect(() => measureFace(syntheticFace(), Infinity, 300)).toThrow();
    expect(() => measureFace(Array.from({ length: 478 }, () => ({ x: 0, y: 0 })), 200, 300)).toThrow();
    const noWidth = syntheticFace(); noWidth[234] = noWidth[454];
    expect(() => measureFace(noWidth, 200, 300)).toThrow();
  });
});
