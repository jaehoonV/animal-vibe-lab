import { ANIMAL_IDS, type AnimalId, type Gender } from '../data/animals';
import { cropAroundFace, type Box } from './result-image';
import type { AnimalScore } from './scoring';

/**
 * KakaoTalk on Android can only download files that exist on a server, so it cannot save an image made in the page.
 * Instead of uploading the photo, the result travels to the phone's own browser in the URL fragment, which browsers
 * never include in requests. The receiving page removes it from the address bar immediately.
 */
const PREFIX = '#result=';
/** Keeps the whole link far below Android's limit for data passed between apps. */
export const MAX_PHOTO_CHARS = 48_000;
const MAX_HASH_CHARS = 60_000;
export interface Handoff { animal: AnimalId; gender: Gender; scores: AnimalScore[]; photo: string | null }

const toUrlSafe = (base64: string) => base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromUrlSafe = (value: string) => value.replace(/-/g, '+').replace(/_/g, '/');

export function encodeHandoff({ animal, gender, scores, photo }: Handoff): string {
  const top = scores.slice(0, 3).map(({ id, percent }) => `${id}-${percent}`).join(',');
  return `${PREFIX}${animal}.${gender}.${toUrlSafe(btoa(top))}.${photo ? toUrlSafe(photo) : ''}`;
}

/** Returns null for anything that is not a well-formed result: the link could have been edited by anyone. */
export function decodeHandoff(hash: string): Handoff | null {
  if (!hash.startsWith(PREFIX) || hash.length > MAX_HASH_CHARS) return null;
  const [animal, gender, encodedScores, photo, ...rest] = hash.slice(PREFIX.length).split('.');
  const isAnimal = (value: string): value is AnimalId => (ANIMAL_IDS as readonly string[]).includes(value);
  if (rest.length || photo === undefined || !isAnimal(animal) || (gender !== 'male' && gender !== 'female')) return null;
  // "/9j/" is how every base64 JPEG begins.
  if (photo && !/^_9j_[\w-]+$/.test(photo)) return null;
  let text: string;
  try { text = atob(fromUrlSafe(encodedScores)); } catch { return null; }
  const scores: AnimalScore[] = [];
  for (const entry of text.split(',')) {
    const match = /^([a-z]+)-(\d{1,3}(?:\.\d)?)$/.exec(entry);
    if (!match || !isAnimal(match[1]) || Number(match[2]) > 100) return null;
    scores.push({ id: match[1], percent: Number(match[2]), probability: Number(match[2]) / 100 });
  }
  if (scores.length > 3 || scores[0].id !== animal) return null;
  return { animal, gender, scores, photo: photo ? fromUrlSafe(photo) : null };
}

/** The same face crop the result image uses, as a JPEG small enough to fit in a link. */
export function packPhoto(source: HTMLCanvasElement, face: Box | null): string | null {
  const crop = cropAroundFace(source.width, source.height, 0.75, face);
  for (const [width, height] of [[450, 600], [360, 480], [270, 360]]) {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.imageSmoothingQuality = 'high';
    context.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
    for (const quality of [0.85, 0.75, 0.65, 0.5]) {
      const base64 = canvas.toDataURL('image/jpeg', quality).split(',')[1];
      if (base64.length <= MAX_PHOTO_CHARS) return base64;
    }
  }
  return null;
}

export async function unpackPhoto(base64: string): Promise<HTMLCanvasElement> {
  const image = new Image();
  image.src = `data:image/jpeg;base64,${base64}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
  canvas.getContext('2d')!.drawImage(image, 0, 0);
  return canvas;
}

/** Reads a handed-over result once and clears it from the address bar. */
export function takeHandoff(): Handoff | null {
  const { hash, pathname, search } = window.location;
  if (!hash.startsWith(PREFIX)) return null;
  window.history.replaceState(null, '', pathname + search);
  return decodeHandoff(hash);
}
