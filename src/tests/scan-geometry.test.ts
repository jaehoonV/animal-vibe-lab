import { describe, expect, it } from 'vitest';
import { scanFaceBox, scanRegionGeometry, zoomToFace, type FaceScanData } from '../lib/scan-geometry';

const data: FaceScanData = {
  landmarks: [{ x: 0.25, y: 0.5 }, { x: 0.75, y: 0.25 }, { x: 0.5, y: 0.8 }],
  connections: { outline: [{ start: 0, end: 1 }, { start: 1, end: 2 }], eyes: [], nose: [{ start: 0, end: 1 }, { start: 2, end: 0 }], mouth: [], mesh: [] },
  measurements: {} as FaceScanData['measurements'],
};
describe('scan overlay coordinates', () => {
  it('maps normalized positions into the original non-square image without roll correction', () => {
    const geometry = scanRegionGeometry(data, 'outline', 200, 400);
    expect(geometry.points).toEqual([{ x: 50, y: 200 }, { x: 150, y: 100 }, { x: 100, y: 320 }]);
    expect(geometry.paths).toEqual(['M50 200L150 100L100 320']);
  });
  it('deduplicates points and leaves empty regions empty', () => {
    expect(scanRegionGeometry(data, 'outline', 200, 400).points).toHaveLength(3);
    expect(scanRegionGeometry(data, 'eyes', 200, 400)).toEqual({ points: [], paths: [] });
  });
  it('skips connections with missing or invalid landmarks without changing input', () => {
    const invalid = { ...data, landmarks: [{ x: NaN, y: 0 }, data.landmarks[1]] };
    expect(scanRegionGeometry(invalid, 'outline', 200, 400)).toEqual({ points: [], paths: [] });
    expect(data.landmarks[0]).toEqual({ x: 0.25, y: 0.5 });
  });
  it('starts a new stroke where the lines are not connected', () => {
    expect(scanRegionGeometry(data, 'nose', 200, 400).paths).toEqual(['M50 200L150 100', 'M100 320L50 200']);
  });
  it('returns empty geometry for invalid dimensions', () => {
    for (const [width, height] of [[0, 200], [200, -1], [NaN, 200], [200, Infinity]]) {
      expect(scanRegionGeometry(data, 'outline', width, height)).toEqual({ points: [], paths: [] });
    }
  });
});

describe('zooming to a face', () => {
  const view = { width: 1600, height: 1000 };
  const onScreen = (value: number, zoom: { scale: number }, shift: number) => value * zoom.scale + shift;
  it('centres a small face and enlarges it', () => {
    const face = { x: 450, y: 420, width: 100, height: 140 }, zoom = zoomToFace(face, 1000, 1000, view);
    expect(zoom.scale).toBeGreaterThan(3);
    expect(onScreen(500, zoom, zoom.x)).toBeCloseTo(500); expect(onScreen(490, zoom, zoom.y)).toBeCloseTo(500);
  });
  it('keeps the photo covering the view for a face in the corner', () => {
    const zoom = zoomToFace({ x: 0, y: 0, width: 100, height: 140 }, 1000, 1000, view);
    expect(onScreen(0, zoom, zoom.x)).toBeCloseTo(-300); expect(onScreen(0, zoom, zoom.y)).toBeCloseTo(0);
    expect(onScreen(1000, zoom, zoom.x)).toBeGreaterThan(1300);
  });
  it('never shrinks the photo, and stays still without a face', () => {
    expect(zoomToFace({ x: 0, y: 0, width: 1000, height: 1000 }, 1000, 1000, view)).toEqual({ scale: 1, x: 0, y: 0 });
    expect(zoomToFace(null, 1000, 1000, view)).toEqual({ scale: 1, x: 0, y: 0 });
  });
  it('finds the face in photo pixels', () => {
    const box = scanFaceBox(data, 200, 400)!;
    expect(box.x).toBe(50); expect(box.y).toBe(100); expect(box.width).toBe(100); expect(box.height).toBeCloseTo(220);
    expect(scanFaceBox({ ...data, landmarks: [] }, 200, 400)).toBeNull();
  });
});
