import type { Features } from '../data/animals';

/** Model depth uses the same scale as x; smaller is closer to the camera. */
export interface Point { x: number; y: number; z?: number }
/** smile is the model's expression strength, from 0 to 1; geometry alone leaves it at zero. */
export interface Measurements extends Features { roll: number; smile: number }
const EPSILON = 1e-6;
export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
export function safeRatio(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || Math.abs(denominator) < EPSILON) return 0;
  return numerator / denominator;
}
export const degrees = (radians: number): number => radians * 180 / Math.PI;
export function rotatePoint(point: Point, origin: Point, angle: number): Point {
  const x = point.x - origin.x;
  const y = point.y - origin.y;
  return { x: origin.x + x * Math.cos(angle) - y * Math.sin(angle), y: origin.y + x * Math.sin(angle) + y * Math.cos(angle) };
}
const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const REQUIRED_INDICES = [10, 152, 234, 454, 33, 133, 159, 145, 362, 263, 386, 374, 172, 397, 61, 291, 2, 105, 52, 334, 282, 107, 55, 70, 46, 336, 285, 300, 276];

const leftEye = (points: readonly Point[]) => midpoint(points[33], points[133]);
const rightEye = (points: readonly Point[]) => midpoint(points[362], points[263]);
const eyeLineAngle = (points: readonly Point[]) => { const left = leftEye(points), right = rightEye(points); return Math.atan2(right.y - left.y, right.x - left.x); };

function requireLandmarks(landmarks: readonly Point[], width: number, height: number): void {
  if (!(width > 0 && height > 0) || !Number.isFinite(width + height)) throw new Error('이미지 크기를 확인할 수 없어요.');
  for (const index of REQUIRED_INDICES) {
    const point = landmarks[index];
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) throw new Error('얼굴 특징을 충분히 읽지 못했어요. 정면 사진으로 다시 시도해 주세요.');
  }
}

/** Where to cut an upright close-up: rotate the photo by -roll around its origin, then centre on x, y. Pixels. */
export function uprightFace(landmarks: readonly Point[], width: number, height: number): { roll: number; x: number; y: number; size: number } {
  requireLandmarks(landmarks, width, height);
  const points = landmarks.map((p) => ({ x: p.x * width, y: p.y * height }));
  const roll = eyeLineAngle(points);
  const turned = points.map((p) => rotatePoint(p, { x: 0, y: 0 }, -roll));
  const xs = turned.map((p) => p.x), ys = turned.map((p) => p.y);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  return { roll, x: (left + right) / 2, y: (top + bottom) / 2, size: Math.max(right - left, bottom - top) };
}

type Vector = [number, number, number];
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const between = (from: Vector, to: Vector): Vector => [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
const unit = (v: Vector): Vector => {
  const length = Math.hypot(...v);
  if (length < EPSILON) throw new Error('얼굴 비율을 측정하지 못했어요. 다른 사진을 골라 주세요.');
  return [v[0] / length, v[1] / length, v[2] / length];
};

/**
 * Looks at the face straight on: the horizontal axis runs from cheek to cheek and the vertical one from forehead to chin, in depth too.
 * Without this, a head turned aside looks narrow and every long-faced animal scores too high.
 */
function faceOn(landmarks: readonly Point[], width: number, height: number): Point[] {
  const points = landmarks.map((p): Vector => [p.x * width, p.y * height, Number.isFinite(p.z) ? p.z! * width : 0]);
  const across = unit(between(points[234], points[454]));
  const down = between(points[10], points[152]);
  const lean = dot(down, across);
  const along = unit([down[0] - lean * across[0], down[1] - lean * across[1], down[2] - lean * across[2]]);
  return points.map((p) => ({ x: dot(p, across), y: dot(p, along) }));
}

/** Convert normalized coordinates to pixels BEFORE angles/rotation, so non-square images are correct. */
export function measureFace(landmarks: readonly Point[], width: number, height: number): Measurements {
  requireLandmarks(landmarks, width, height);
  const points = faceOn(landmarks, width, height);
  const left = leftEye(points), right = rightEye(points);
  const eyeDistance = distance(left, right);
  if (eyeDistance < EPSILON) throw new Error('눈의 위치를 구분하지 못했어요. 더 선명한 사진을 골라 주세요.');
  const level = eyeLineAngle(points);
  const origin = midpoint(left, right);
  const corrected = points.map((p) => rotatePoint(p, origin, -level));
  const p = (i: number) => corrected[i];
  const faceWidth = distance(p(234), p(454));
  const faceHeight = distance(p(10), p(152));
  const eyeWidthL = distance(p(33), p(133));
  const eyeWidthR = distance(p(362), p(263));
  if (Math.min(faceWidth, faceHeight, eyeWidthL, eyeWidthR) < EPSILON) throw new Error('얼굴 비율을 측정하지 못했어요. 다른 사진을 골라 주세요.');
  const tilt = (inner: Point, outer: Point) => degrees(Math.atan2(inner.y - outer.y, Math.abs(inner.x - outer.x)));
  return {
    smile: 0,
    roll: degrees(eyeLineAngle(landmarks.map((point) => ({ x: point.x * width, y: point.y * height })))),
    eyeTilt: (tilt(p(133), p(33)) + tilt(p(362), p(263))) / 2,
    eyeAspect: (safeRatio(distance(p(159), p(145)), eyeWidthL) + safeRatio(distance(p(386), p(374)), eyeWidthR)) / 2,
    faceAspect: safeRatio(faceHeight, faceWidth),
    jawRatio: safeRatio(distance(p(172), p(397)), faceWidth),
    mouthRatio: safeRatio(distance(p(61), p(291)), faceWidth),
    eyeSpacing: safeRatio(eyeDistance, faceWidth),
    // From eye level straight down to the base of the nose; the eyes are level here.
    noseLength: safeRatio(Math.max(0, p(2).y - origin.y), faceHeight),
    // Upper to lower brow edge at the arch. The model places these points by shape, so this is not how dense or dark the hair is.
    browShape: safeRatio((distance(p(105), p(52)) + distance(p(334), p(282))) / 2, faceHeight),
    // From the middle of the inner brow end to the middle of the outer one; positive when the tail is higher. The eyes are level here.
    browSlope: (tilt(midpoint(p(107), p(55)), midpoint(p(70), p(46))) + tilt(midpoint(p(336), p(285)), midpoint(p(300), p(276)))) / 2,
  };
}

/** Averages repeated readings of one face. */
export function averageMeasurements(readings: readonly Measurements[]): Measurements {
  if (!readings.length) throw new Error('얼굴 비율을 측정하지 못했어요. 다른 사진을 골라 주세요.');
  const mean = (key: keyof Measurements) => readings.reduce((sum, reading) => sum + reading[key], 0) / readings.length;
  return { smile: mean('smile'), roll: mean('roll'), eyeTilt: mean('eyeTilt'), eyeAspect: mean('eyeAspect'), faceAspect: mean('faceAspect'), jawRatio: mean('jawRatio'), mouthRatio: mean('mouthRatio'), eyeSpacing: mean('eyeSpacing'), noseLength: mean('noseLength'), browShape: mean('browShape'), browSlope: mean('browSlope') };
}
