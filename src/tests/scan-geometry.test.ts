import { describe, expect, it } from 'vitest';
import { scanRegionGeometry, type FaceScanData } from '../lib/scan-geometry';

const data: FaceScanData = {
  landmarks: [{ x: 0.25, y: 0.5 }, { x: 0.75, y: 0.25 }, { x: 0.5, y: 0.8 }],
  connections: { outline: [{ start: 0, end: 1 }, { start: 1, end: 2 }], eyes: [], details: [] },
};
describe('scan overlay coordinates', () => {
  it('maps normalized positions into the original non-square image without roll correction', () => {
    const geometry = scanRegionGeometry(data, 'outline', 200, 400);
    expect(geometry.points).toEqual([{ x: 50, y: 200 }, { x: 150, y: 100 }, { x: 100, y: 320 }]);
    expect(geometry.lines[0]).toEqual({ start: { x: 50, y: 200 }, end: { x: 150, y: 100 } });
  });
  it('deduplicates points and leaves empty regions empty', () => {
    expect(scanRegionGeometry(data, 'outline', 200, 400).points).toHaveLength(3);
    expect(scanRegionGeometry(data, 'eyes', 200, 400)).toEqual({ points: [], lines: [] });
  });
  it('skips connections with missing or invalid landmarks without changing input', () => {
    const invalid = { ...data, landmarks: [{ x: NaN, y: 0 }, data.landmarks[1]] };
    expect(scanRegionGeometry(invalid, 'outline', 200, 400)).toEqual({ points: [], lines: [] });
    expect(data.landmarks[0]).toEqual({ x: 0.25, y: 0.5 });
  });
  it('returns empty geometry for invalid dimensions', () => {
    for (const [width, height] of [[0, 200], [200, -1], [NaN, 200], [200, Infinity]]) {
      expect(scanRegionGeometry(data, 'outline', width, height)).toEqual({ points: [], lines: [] });
    }
  });
});
