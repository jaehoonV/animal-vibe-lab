import { faceBounds, type Box } from './result-image';
import type { Measurements, Point } from './geometry';

export interface ScanConnection { start: number; end: number }
export const SCAN_REGIONS = ['outline', 'eyes', 'nose', 'mouth'] as const;
export type ScanRegion = (typeof SCAN_REGIONS)[number];
export interface FaceScanData {
  landmarks: readonly Point[];
  connections: Record<ScanRegion | 'mesh', readonly ScanConnection[]>;
  measurements: Measurements;
}

/** Use original, unrotated image coordinates so tilted faces stay aligned with the photo. Each path is one unbroken stroke. */
export function scanRegionGeometry(data: FaceScanData, region: ScanRegion | 'mesh', width: number, height: number): { points: Point[]; paths: string[] } {
  if (![width, height].every((value) => Number.isFinite(value) && value > 0)) return { points: [], paths: [] };
  const valid = (point: Point | undefined): point is Point => !!point && Number.isFinite(point.x) && Number.isFinite(point.y);
  const connections = data.connections[region].filter(({ start, end }) => valid(data.landmarks[start]) && valid(data.landmarks[end]));
  const pixel = (index: number) => ({ x: data.landmarks[index].x * width, y: data.landmarks[index].y * height });
  const at = (index: number) => { const { x, y } = pixel(index); return `${+x.toFixed(1)} ${+y.toFixed(1)}`; };
  const paths: string[] = [];
  let last = -1;
  for (const { start, end } of connections) {
    if (start === last) paths[paths.length - 1] += `L${at(end)}`; else paths.push(`M${at(start)}L${at(end)}`);
    last = end;
  }
  return { points: [...new Set(connections.flatMap(({ start, end }) => [start, end]))].map(pixel), paths };
}

/** The face in photo pixels. */
export function scanFaceBox({ landmarks }: FaceScanData, width: number, height: number): Box | null {
  const box = faceBounds(landmarks);
  return box && box.width > 0 && box.height > 0 ? { x: box.x * width, y: box.y * height, width: box.width * width, height: box.height * height } : null;
}

export interface ScanView { scale: number; x: number; y: number }
/**
 * Moves the camera to one face. `view` is the visible area in photo pixels and is centred on the photo.
 * The photo keeps covering the view wherever it is large enough.
 */
export function zoomToFace(face: Box | null, width: number, height: number, view: { width: number; height: number }): ScanView {
  if (!face) return { scale: 1, x: 0, y: 0 };
  const scale = Math.min(6, Math.max(1, Math.min(view.height * 0.64 / face.height, view.width * 0.5 / face.width)));
  const shift = (size: number, visible: number, center: number) => {
    const wanted = size / 2 - center * scale, spare = (visible - size) / 2;
    const first = -spare, last = size + spare - size * scale;
    return first > last ? Math.min(first, Math.max(last, wanted)) : (size - size * scale) / 2;
  };
  return { scale, x: shift(width, view.width, face.x + face.width / 2), y: shift(height, view.height, face.y + face.height / 2) };
}
