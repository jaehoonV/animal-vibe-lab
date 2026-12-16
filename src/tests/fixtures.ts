import type { Point } from '../lib/geometry';

/** Synthetic anatomy with known pixel measurements: 100x140 face, 20x6 eyes. */
export function syntheticFace(): Point[] {
  const points = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  const positions: Record<number, [number, number]> = {
    10: [50, 0], 152: [50, 140], 234: [0, 65], 454: [100, 65],
    33: [22, 45], 133: [42, 45], 159: [32, 42], 145: [32, 48],
    362: [58, 45], 263: [78, 45], 386: [68, 42], 374: [68, 48],
    172: [12, 110], 397: [88, 110], 61: [32, 100], 291: [68, 100],
  };
  for (const [index, [x, y]] of Object.entries(positions)) points[Number(index)] = { x: x / 200, y: y / 300 };
  return points;
}
