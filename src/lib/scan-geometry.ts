import type { Point } from './geometry';
import type { ScanPhase } from './analysis-session';

export interface ScanConnection { start: number; end: number }
export interface FaceScanData {
  landmarks: readonly Point[];
  connections: Record<ScanPhase, readonly ScanConnection[]>;
}

/** Use original, unrotated image coordinates so tilted faces stay aligned with the preview. */
export function scanRegionGeometry(data: FaceScanData, phase: ScanPhase, width: number, height: number) {
  if (![width, height].every((value) => Number.isFinite(value) && value > 0)) return { points: [], lines: [] };
  const valid = (point: Point | undefined): point is Point => !!point && Number.isFinite(point.x) && Number.isFinite(point.y);
  const connections = data.connections[phase].filter(({ start, end }) => valid(data.landmarks[start]) && valid(data.landmarks[end]));
  const pixel = (index: number) => ({ x: data.landmarks[index].x * width, y: data.landmarks[index].y * height });
  return {
    points: [...new Set(connections.flatMap(({ start, end }) => [start, end]))].map(pixel),
    lines: connections.map(({ start, end }) => ({ start: pixel(start), end: pixel(end) })),
  };
}
