import { ANIMAL_IDS, type AnimalId, type Gender } from '../data/animals';
import { cropBesideOther, type Box, type MatchPhoto } from './result-image';
import type { AnimalScore } from './scoring';

/**
 * KakaoTalk on Android can only download files that exist on a server, so it cannot save an image made in the page.
 * Instead of uploading the photo, the result travels to the phone's own browser in the URL fragment, which browsers
 * never include in requests. The receiving page removes it from the address bar immediately.
 */
const PREFIX = '#result=';
const MATCH_PREFIX = '#match=';
/** Keeps the whole link far below Android's limit for data passed between apps. */
export const MAX_PHOTO_CHARS = 48_000;
export const MAX_PHOTO_WIDTH = 450;
export const MAX_PHOTO_HEIGHT = 600;
const MAX_HASH_CHARS = 60_000;
/** Two photos share the same link. */
const MAX_MATCH_PHOTO_CHARS = 28_000;
/** Read before takeHandoff clears the address bar. */
export const arrivedByHandoff = typeof window !== 'undefined' && [PREFIX, MATCH_PREFIX].some((prefix) => window.location.hash.startsWith(prefix));
export interface Handoff { animal: AnimalId; gender: Gender; scores: AnimalScore[]; photo: string | null }
/** Two people's match. The score follows from the animals, so it is not part of the link. */
export type MatchHandoff = [Omit<Handoff, 'scores'>, Omit<Handoff, 'scores'>];

const toUrlSafe = (base64: string) => base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromUrlSafe = (value: string) => value.replace(/-/g, '+').replace(/_/g, '/');

const validPhotoSize = (width: number, height: number): boolean => width > 0 && height > 0 && width <= MAX_PHOTO_WIDTH && height <= MAX_PHOTO_HEIGHT;

/** Check bounded JPEG headers before asking the browser to allocate decoded pixels. */
function photoDimensions(base64: string): { width: number; height: number } | null {
  if (base64.length > MAX_PHOTO_CHARS || !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(base64)) return null;
  let bytes: string;
  try { bytes = atob(base64); } catch { return null; }
  const byte = (offset: number) => bytes.charCodeAt(offset);
  const word = (offset: number) => byte(offset) * 256 + byte(offset + 1);
  if (bytes.length < 4 || word(0) !== 0xffd8 || word(bytes.length - 2) !== 0xffd9) return null;
  let offset = 2;
  let size: { width: number; height: number } | null = null;
  while (offset < bytes.length - 2) {
    if (byte(offset++) !== 0xff) return null;
    while (byte(offset) === 0xff) offset++;
    const marker = byte(offset++);
    if (marker === 0 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) return null;
    const length = word(offset);
    if (!Number.isFinite(length) || length < 2 || offset + length > bytes.length - 2) return null;
    if (marker === 0xda) {
      const components = byte(offset + 2);
      return size && components >= 1 && components <= 4 && length === 6 + 2 * components ? size : null;
    }
    // Baseline, extended sequential and progressive JPEG; reject duplicate/unsupported frames.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      if (size || ![0xc0, 0xc1, 0xc2].includes(marker) || length < 8 || byte(offset + 2) !== 8) return null;
      const components = byte(offset + 7);
      const height = word(offset + 3), width = word(offset + 5);
      if (components < 1 || components > 4 || length !== 8 + 3 * components || !validPhotoSize(width, height)) return null;
      size = { width, height };
    }
    offset += length;
  }
  return null;
}

export function encodeHandoff({ animal, gender, scores, photo }: Handoff): string {
  const top = scores.slice(0, 3).map(({ id, percent }) => `${id}-${percent}`).join(',');
  return `${PREFIX}${animal}.${gender}.${toUrlSafe(btoa(top))}.${photo ? toUrlSafe(photo) : ''}`;
}

const isAnimal = (value: string): value is AnimalId => (ANIMAL_IDS as readonly string[]).includes(value);
const isGender = (value: string): value is Gender => value === 'male' || value === 'female';
/** The photo in a link as base64, null when there is none, or undefined when it must not be opened. */
function linkedPhoto(photo: string): string | null | undefined {
  if (!photo) return null;
  // "/9j/" is how every base64 JPEG begins.
  if (!/^_9j_[\w-]+$/.test(photo)) return undefined;
  const base64 = fromUrlSafe(photo);
  return photoDimensions(base64) ? base64 : undefined;
}

/** Returns null for anything that is not a well-formed result: the link could have been edited by anyone. */
export function decodeHandoff(hash: string): Handoff | null {
  if (!hash.startsWith(PREFIX) || hash.length > MAX_HASH_CHARS) return null;
  const [animal, gender, encodedScores, photo, ...rest] = hash.slice(PREFIX.length).split('.');
  if (rest.length || photo === undefined || !isAnimal(animal) || !isGender(gender)) return null;
  const base64 = linkedPhoto(photo);
  if (base64 === undefined) return null;
  let text: string;
  try { text = atob(fromUrlSafe(encodedScores)); } catch { return null; }
  const scores: AnimalScore[] = [];
  for (const entry of text.split(',')) {
    const match = /^([a-z]+)-(\d{1,3}(?:\.\d)?)$/.exec(entry);
    if (!match || !isAnimal(match[1]) || Number(match[2]) > 100) return null;
    scores.push({ id: match[1], percent: Number(match[2]), probability: Number(match[2]) / 100 });
  }
  if (scores.length > 3 || scores[0].id !== animal) return null;
  return { animal, gender, scores, photo: base64 };
}

export const encodeMatchHandoff = (people: MatchHandoff): string =>
  MATCH_PREFIX + people.map(({ animal, gender, photo }) => `${animal}.${gender}.${photo ? toUrlSafe(photo) : ''}`).join('.');

/** As strict as decodeHandoff. Either both people have a photo or neither does. */
export function decodeMatchHandoff(hash: string): MatchHandoff | null {
  if (!hash.startsWith(MATCH_PREFIX) || hash.length > MAX_HASH_CHARS) return null;
  const parts = hash.slice(MATCH_PREFIX.length).split('.');
  if (parts.length !== 6) return null;
  const people: Omit<Handoff, 'scores'>[] = [];
  for (const [animal, gender, photo] of [parts.slice(0, 3), parts.slice(3)]) {
    const base64 = linkedPhoto(photo);
    if (!isAnimal(animal) || !isGender(gender) || base64 === undefined) return null;
    people.push({ animal, gender, photo: base64 });
  }
  return (people[0].photo === null) === (people[1].photo === null) ? [people[0], people[1]] : null;
}

/** Both faces, or neither when one of them cannot be made small enough. */
export function packPhotos(photos: MatchPhoto[]): (string | null)[] {
  const packed = photos.map(({ canvas, face, other }) => packPhoto(canvas, face, MAX_MATCH_PHOTO_CHARS, other));
  return packed.every(Boolean) ? packed : packed.map(() => null);
}

/** The same face crop the result image uses, as a JPEG small enough to fit in a link. */
export function packPhoto(source: HTMLCanvasElement, face: Box | null, maxChars = MAX_PHOTO_CHARS, other: Box | null = null): string | null {
  const crop = cropBesideOther(source.width, source.height, 0.75, face, other);
  for (const [width, height] of [[MAX_PHOTO_WIDTH, MAX_PHOTO_HEIGHT], [360, 480], [270, 360]]) {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.imageSmoothingQuality = 'high';
    context.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
    for (const quality of [0.85, 0.75, 0.65, 0.5]) {
      const base64 = canvas.toDataURL('image/jpeg', quality).split(',')[1];
      if (base64.length <= maxChars) return base64;
    }
  }
  return null;
}

export async function unpackPhoto(base64: string): Promise<HTMLCanvasElement> {
  const expected = photoDimensions(base64);
  if (!expected) throw new Error('올바르지 않은 결과 사진이에요.');
  const image = new Image();
  image.src = `data:image/jpeg;base64,${base64}`;
  await image.decode();
  if (!validPhotoSize(image.naturalWidth, image.naturalHeight) || image.naturalWidth !== expected.width || image.naturalHeight !== expected.height) throw new Error('결과 사진의 해상도가 올바르지 않아요.');
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('결과 사진을 열지 못했어요.');
  context.drawImage(image, 0, 0);
  return canvas;
}

/** Reads a handed-over result once and clears it from the address bar. */
export function takeHandoff(): Handoff | MatchHandoff | null {
  const { hash, pathname, search } = window.location;
  if (!arrivedByHandoff) return null;
  window.history.replaceState(null, '', pathname + search);
  return decodeHandoff(hash) ?? decodeMatchHandoff(hash);
}
