import type { Point } from './geometry';
import { cropAroundFace, faceBounds, type Box } from './result-image';

export const MAX_PEOPLE = 10;
/**
 * The detector shrinks the whole photo, so it misses faces narrower than about 12% of the longer side.
 * Unless the largest face is this wide, someone further back may be that small and the photo is searched in tiles as well.
 */
const LARGE_FACE = 0.3;
/** Faces much smaller than the largest one are passers-by or pictures in the background. */
const BACKGROUND_FACE = 0.3;
const TILE_SHARE = 0.6;
const MIN_TILE = 240;

export type Landmarks = readonly Point[];

/** Overlapping windows, in pixels. Any face up to half a tile wide fits completely inside at least one of them. */
export function searchTiles(width: number, height: number): Box[] {
  if (!(width > 0 && height > 0) || !Number.isFinite(width + height)) return [];
  const size = Math.max(MIN_TILE, Math.round(Math.min(width, height) * TILE_SHARE));
  const starts = (length: number) => {
    const last = length - Math.min(size, length), count = Math.ceil(last / (size / 2)) + 1;
    return Array.from({ length: count }, (_, i) => count === 1 ? 0 : Math.round(last * i / (count - 1)));
  };
  return starts(height).flatMap((y) => starts(width).map((x) => ({ x, y, width: Math.min(size, width), height: Math.min(size, height) })));
}

export function needsTiles(faces: readonly Landmarks[], width: number, height: number): boolean {
  const largest = Math.max(0, ...faces.map((face) => (faceBounds(face)?.width ?? 0) * width));
  return largest < Math.max(width, height) * LARGE_FACE;
}

/** Moves tile coordinates to the whole photo. Faces cut off by an inner tile edge are dropped; a neighbouring tile holds them whole. */
export function fromTile(face: Landmarks, tile: Box, width: number, height: number): Landmarks | null {
  const box = faceBounds(face);
  if (!box) return null;
  const edge = 0.01;
  if ((box.x < edge && tile.x > 0) || (box.y < edge && tile.y > 0)
    || (box.x + box.width > 1 - edge && tile.x + tile.width < width) || (box.y + box.height > 1 - edge && tile.y + tile.height < height)) return null;
  return face.map((point) => ({ x: (tile.x + point.x * tile.width) / width, y: (tile.y + point.y * tile.height) / height, z: (point.z ?? 0) * tile.width / width }));
}

/** One entry per person, without duplicates or distant background faces, ordered as seen from left to right. */
export function distinctPeople(faces: readonly Landmarks[], width: number, height: number): { landmarks: Landmarks; box: Box }[] {
  const people: { landmarks: Landmarks; box: Box; x: number; y: number; size: number }[] = [];
  for (const landmarks of faces) {
    const box = faceBounds(landmarks);
    if (!box || box.width <= 0) continue;
    const person = { landmarks, box, x: (box.x + box.width / 2) * width, y: (box.y + box.height / 2) * height, size: box.width * width };
    if (!people.some((other) => Math.hypot(other.x - person.x, other.y - person.y) < Math.max(other.size, person.size) * 0.5)) people.push(person);
  }
  const largest = Math.max(0, ...people.map((person) => person.size));
  return people.filter((person) => person.size >= largest * BACKGROUND_FACE)
    .sort((a, b) => b.size - a.size).slice(0, MAX_PEOPLE)
    .sort((a, b) => a.x - b.x)
    .map(({ landmarks, box }) => ({ landmarks, box }));
}

/** Small square picture of one face, kept in memory like the photo itself. */
export function faceThumbnail(photo: HTMLCanvasElement, face: Box): string {
  const crop = cropAroundFace(photo.width, photo.height, 1, face);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 160;
  canvas.getContext('2d')?.drawImage(photo, crop.x, crop.y, crop.width, crop.height, 0, 0, 160, 160);
  return canvas.toDataURL('image/jpeg', 0.85);
}
