import type { Features } from '../data/animals';

export interface Point { x: number; y: number }
export interface Measurements extends Features { roll: number }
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
const REQUIRED_INDICES = [10, 152, 234, 454, 33, 133, 159, 145, 362, 263, 386, 374, 172, 397, 61, 291];

/** Convert normalized coordinates to pixels BEFORE angles/rotation, so non-square images are correct. */
export function measureFace(landmarks: readonly Point[], width: number, height: number): Measurements {
  if (!(width > 0 && height > 0) || !Number.isFinite(width + height)) throw new Error('이미지 크기를 확인할 수 없어요.');
  for (const index of REQUIRED_INDICES) {
    const point = landmarks[index];
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) throw new Error('얼굴 특징을 충분히 읽지 못했어요. 정면 사진으로 다시 시도해 주세요.');
  }
  const points = landmarks.map((p) => ({ x: p.x * width, y: p.y * height }));
  const left = midpoint(points[33], points[133]);
  const right = midpoint(points[362], points[263]);
  const eyeDistance = distance(left, right);
  if (eyeDistance < EPSILON) throw new Error('눈의 위치를 구분하지 못했어요. 더 선명한 사진을 골라 주세요.');
  const roll = Math.atan2(right.y - left.y, right.x - left.x);
  const origin = midpoint(left, right);
  const corrected = points.map((p) => rotatePoint(p, origin, -roll));
  const p = (i: number) => corrected[i];
  const faceWidth = distance(p(234), p(454));
  const faceHeight = distance(p(10), p(152));
  const eyeWidthL = distance(p(33), p(133));
  const eyeWidthR = distance(p(362), p(263));
  if (Math.min(faceWidth, faceHeight, eyeWidthL, eyeWidthR) < EPSILON) throw new Error('얼굴 비율을 측정하지 못했어요. 다른 사진을 골라 주세요.');
  const tilt = (inner: Point, outer: Point) => degrees(Math.atan2(inner.y - outer.y, Math.abs(inner.x - outer.x)));
  return {
    roll: degrees(roll),
    eyeTilt: (tilt(p(133), p(33)) + tilt(p(362), p(263))) / 2,
    eyeAspect: (safeRatio(distance(p(159), p(145)), eyeWidthL) + safeRatio(distance(p(386), p(374)), eyeWidthR)) / 2,
    faceAspect: safeRatio(faceHeight, faceWidth),
    jawRatio: safeRatio(distance(p(172), p(397)), faceWidth),
    mouthRatio: safeRatio(distance(p(61), p(291)), faceWidth),
    eyeSpacing: safeRatio(eyeDistance, faceWidth),
  };
}
