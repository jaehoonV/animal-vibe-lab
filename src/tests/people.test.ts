import { describe, expect, it } from 'vitest';
import { distinctPeople, fromTile, MAX_PEOPLE, needsTiles, searchTiles } from '../lib/people';

const face = (x: number, y: number, width: number, height = width * 1.3) => [{ x, y }, { x: x + width, y: y + height }];
describe('finding every person in a photo', () => {
  it('covers the whole photo with overlapping tiles', () => {
    for (const [width, height] of [[1280, 960], [960, 1280], [1280, 300], [100, 80]]) {
      const tiles = searchTiles(width, height);
      expect(tiles.length).toBeLessThan(30);
      for (const tile of tiles) { expect(tile.x + tile.width).toBeLessThanOrEqual(width); expect(tile.y + tile.height).toBeLessThanOrEqual(height); }
      const faceSize = Math.min(tiles[0].width, tiles[0].height) / 2 - 2;
      for (let x = 0; x <= width - faceSize; x += 37) for (let y = 0; y <= height - faceSize; y += 37) {
        expect(tiles.some((tile) => tile.x <= x && tile.y <= y && tile.x + tile.width >= x + faceSize && tile.y + tile.height >= y + faceSize)).toBe(true);
      }
    }
    expect(searchTiles(0, 100)).toEqual([]);
  });
  it('searches in tiles only when faces are small or missing', () => {
    expect(needsTiles([], 1280, 960)).toBe(true);
    expect(needsTiles([face(0.1, 0.1, 0.1)], 1280, 960)).toBe(true);
    expect(needsTiles([face(0.1, 0.1, 0.1), face(0.4, 0.1, 0.35)], 1280, 960)).toBe(false);
    // A wide group photo: one face was found, but it is small compared with the long side.
    expect(needsTiles([face(0.8, 0.2, 0.09)], 1280, 340)).toBe(true);
  });
  it('maps tile positions back and drops faces cut by an inner edge', () => {
    const tile = { x: 100, y: 200, width: 400, height: 400 };
    expect(fromTile([{ x: 0.5, y: 0.5 }, { x: 0.75, y: 0.75 }], tile, 1000, 1000)).toEqual([{ x: 0.3, y: 0.4, z: 0 }, { x: 0.4, y: 0.5, z: 0 }]);
    expect(fromTile([{ x: 0.5, y: 0.5, z: 0.1 }, { x: 0.75, y: 0.75, z: -0.2 }], tile, 1000, 1000)!.map((point) => point.z)).toEqual([0.04, -0.08]);
    expect(fromTile(face(0, 0.2, 0.3), tile, 1000, 1000)).toBeNull();
    expect(fromTile(face(0.75, 0.2, 0.25), tile, 1000, 1000)).toBeNull();
    expect(fromTile(face(0, 0.2, 0.3), { ...tile, x: 0 }, 1000, 1000)).not.toBeNull();
    expect(fromTile([], tile, 1000, 1000)).toBeNull();
  });
  it('merges repeated faces, ignores distant background faces and orders people left to right', () => {
    const people = distinctPeople([face(0.6, 0.2, 0.2), face(0.1, 0.2, 0.2), face(0.61, 0.21, 0.19), face(0.45, 0.1, 0.03), []], 1000, 1000);
    expect(people.map((person) => person.box.x)).toEqual([0.1, 0.6]);
  });
  it('keeps at most the largest ten people', () => {
    const crowd = Array.from({ length: 14 }, (_, i) => face(i * 0.07, 0.2, 0.03 + i * 0.001));
    const people = distinctPeople(crowd, 2000, 1000);
    expect(people).toHaveLength(MAX_PEOPLE);
    expect(people[0].box.x).toBeCloseTo(4 * 0.07);
  });
});
