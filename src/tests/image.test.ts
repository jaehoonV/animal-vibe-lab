import { describe, expect, it } from 'vitest';
import { MAX_FILE_BYTES, resizeDimensions, validateImage } from '../lib/image';

describe('file validation and resizing', () => {
  it.each(['image/jpeg', 'image/png', 'image/webp'])('accepts %s at the size limit', (type) => {
    expect(() => validateImage({ type, size: MAX_FILE_BYTES })).not.toThrow();
  });
  it('rejects unsupported, oversized, and empty files', () => {
    expect(() => validateImage({ type: 'image/heic', size: 100 })).toThrow(/JPG/);
    expect(() => validateImage({ type: 'image/svg+xml', size: 100 })).toThrow();
    expect(() => validateImage({ type: 'image/png', size: MAX_FILE_BYTES + 1 })).toThrow(/15MB/);
    expect(() => validateImage({ type: 'image/png', size: 0 })).toThrow();
  });
  it('preserves aspect ratio and never upscales', () => {
    expect(resizeDimensions(4000, 3000)).toEqual({ width: 1280, height: 960 });
    expect(resizeDimensions(3000, 4000)).toEqual({ width: 960, height: 1280 });
    expect(resizeDimensions(100, 50)).toEqual({ width: 100, height: 50 });
    expect(resizeDimensions(100000, 1)).toEqual({ width: 1280, height: 1 });
  });
  it('rejects invalid dimensions', () => {
    expect(() => resizeDimensions(0, 100)).toThrow();
    expect(() => resizeDimensions(Infinity, 100)).toThrow();
    expect(() => resizeDimensions(100, 100, -1)).toThrow();
  });
});
