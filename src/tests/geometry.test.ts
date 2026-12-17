import { describe, expect, it } from 'vitest';
import { degrees, distance, measureFace, rotatePoint, safeRatio, averageMeasurements, uprightFace } from '../lib/geometry';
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
    expect(result.noseLength).toBeCloseTo(35 / 140);
    expect(result.browShape).toBeCloseTo(5 / 140);
    expect(result.browSlope).toBeCloseTo(-degrees(Math.atan2(2, 20)));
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
    expect(result.noseLength).toBeCloseTo(0.25, 7);
    expect(result.browShape).toBeCloseTo(5 / 140, 7);
    expect(result.browSlope).toBeCloseTo(-degrees(Math.atan2(2, 20)), 7);
  });
  it('reads a raised brow tail as a positive slope without changing the eye tilt or brow shape', () => {
    const face = syntheticFace(), before = measureFace(face, 200, 300);
    for (const index of [70, 46, 300, 276]) face[index].y -= 5 / 300;
    const raised = measureFace(face, 200, 300);
    expect(raised.browSlope).toBeCloseTo(degrees(Math.atan2(3, 20)), 7);
    expect(raised.eyeTilt).toBeCloseTo(before.eyeTilt, 7);
    expect(raised.browShape).toBeCloseTo(before.browShape, 7);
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
describe('turned heads and close-ups', () => {
  /** The synthetic face with the cheeks further back than the middle, turned in space and seen by a flat camera. */
  const turned = (yaw: number, pitch: number) => syntheticFace().map((point) => {
    const x = point.x * 200 - 50, y = point.y * 300 - 70, z = Math.abs(x) * 0.8;
    const side = x * Math.cos(yaw) + z * Math.sin(yaw), depth = -x * Math.sin(yaw) + z * Math.cos(yaw);
    return { x: (side + 100) / 200, y: (y * Math.cos(pitch) - depth * Math.sin(pitch) + 150) / 300, z: (y * Math.sin(pitch) + depth * Math.cos(pitch)) / 200 };
  });
  it('measures the same proportions whichever way the head is turned', () => {
    const front = measureFace(turned(0, 0), 200, 300);
    for (const [yaw, pitch] of [[0.4, 0], [-0.4, 0], [0, 0.3], [0.3, -0.2]]) {
      const side = measureFace(turned(yaw, pitch), 200, 300);
      for (const key of ['eyeTilt', 'eyeAspect', 'faceAspect', 'jawRatio', 'mouthRatio', 'eyeSpacing', 'noseLength', 'browShape', 'browSlope'] as const) expect(side[key], key).toBeCloseTo(front[key], 6);
    }
    const flat = turned(0.4, 0).map(({ x, y }) => ({ x, y }));
    expect(measureFace(flat, 200, 300).faceAspect).toBeGreaterThan(front.faceAspect * 1.05);
  });
  it('frames a tilted face upright and centred', () => {
    const face = uprightFace(syntheticFace(), 200, 300);
    expect(face.roll).toBeCloseTo(0); expect(face.size).toBeCloseTo(150);
    expect(() => uprightFace([], 200, 300)).toThrow();
  });
  it('averages readings', () => {
    const one = measureFace(syntheticFace(), 200, 300);
    expect(averageMeasurements([one, { ...one, faceAspect: one.faceAspect + 0.2 }]).faceAspect).toBeCloseTo(one.faceAspect + 0.1);
    expect(() => averageMeasurements([])).toThrow();
  });
});
