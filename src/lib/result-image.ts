import type { Animal, Gender } from '../data/animals';
import { matchAnimals } from '../data/matches';
import type { Point } from './geometry';
import type { AnimalScore } from './scoring';
import { SITE_URL } from './share';

/** 9:16, so it fills a phone screen or a story. */
export const RESULT_IMAGE_WIDTH = 1080;
export const RESULT_IMAGE_HEIGHT = 1920;
export interface Box { x: number; y: number; width: number; height: number }

/** Face bounds in normalized (0–1) image coordinates. */
export function faceBounds(landmarks: readonly Point[]): Box | null {
  const points = landmarks.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!points.length) return null;
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** Largest crop with the target aspect that stays inside the photo, tightened and centred around the face. */
export function cropAroundFace(width: number, height: number, aspect: number, face: Box | null): Box {
  let cropHeight = Math.min(height, width / aspect);
  let centerX = width / 2, centerY = height / 2;
  if (face) {
    const faceWidth = face.width * width, faceHeight = face.height * height;
    cropHeight = Math.min(cropHeight, Math.max(faceHeight * 2.1, faceWidth * 1.7 / aspect));
    centerX = face.x * width + faceWidth / 2;
    centerY = face.y * height + faceHeight / 2;
  }
  const cropWidth = cropHeight * aspect;
  const clamp = (value: number, max: number) => Math.max(0, Math.min(value, max));
  return { x: clamp(centerX - cropWidth / 2, width - cropWidth), y: clamp(centerY - cropHeight / 2, height - cropHeight), width: cropWidth, height: cropHeight };
}

/** Like cropAroundFace, but keeps the person next to them out of the picture: tighter first, then off-centre. */
export function cropBesideOther(width: number, height: number, aspect: number, face: Box | null, other: Box | null): Box {
  const crop = cropAroundFace(width, height, aspect, face);
  if (!face || !other) return crop;
  const left = face.x * width, right = (face.x + face.width) * width, center = (left + right) / 2;
  const otherLeft = other.x * width, otherRight = (other.x + other.width) * width;
  const onRight = otherLeft + otherRight > left + right;
  // Faces above each other cannot be separated sideways.
  if (onRight ? otherLeft <= right : otherRight >= left) return crop;
  const edge = onRight ? (right + otherLeft) / 2 : (left + otherRight) / 2;
  const room = onRight ? edge : width - edge;
  const cropWidth = Math.min(crop.width, room, Math.max(2 * Math.abs(edge - center), (right - left) * 1.65)), cropHeight = cropWidth / aspect;
  const centered = center - cropWidth / 2;
  const x = onRight ? Math.max(0, Math.min(centered, edge - cropWidth)) : Math.min(width - cropWidth, Math.max(centered, edge));
  const y = Math.max(0, Math.min((face.y + face.height / 2) * height - cropHeight / 2, height - cropHeight));
  return { x, y, width: cropWidth, height: cropHeight };
}

async function loadImage(source: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = source;
  try { await image.decode(); } catch { throw new Error('캐릭터 이미지를 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.'); }
  return image;
}

export interface ResultImageInput { animal: Animal; gender: Gender; top: { score: AnimalScore; animal: Animal }[]; photo: { canvas: HTMLCanvasElement; face: Box | null } | null }

/** Everything both images share: the canvas, its fonts and the drawing helpers. */
async function openCard(characters: { animal: Animal; gender: Gender }[]) {
  const canvas = document.createElement('canvas');
  canvas.width = RESULT_IMAGE_WIDTH; canvas.height = RESULT_IMAGE_HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('이 브라우저에서는 이미지를 만들 수 없어요. 다른 브라우저로 시도해 주세요.');
  const [images] = await Promise.all([
    Promise.all(characters.map(({ animal, gender }) => loadImage(animal.images[gender]))),
    ...[500, 600, 700, 800].map((weight) => document.fonts.load(`${weight} 40px LabSans`, '가A1')),
  ]);
  const family = "LabSans, Pretendard, 'Noto Sans KR', sans-serif";
  const text = (value: string, x: number, y: number, size: number, weight: number, color: string, align: CanvasTextAlign = 'center') => {
    context.font = `${weight} ${size}px ${family}`; context.fillStyle = color; context.textAlign = align; context.fillText(value, x, y);
  };
  const rounded = (x: number, y: number, width: number, height: number, radius: number) => { context.beginPath(); context.roundRect(x, y, width, height, radius); };
  const picture = (source: CanvasImageSource, crop: Box, x: number, y: number, width: number, height: number) => {
    context.save(); rounded(x, y, width, height, 36); context.clip();
    context.drawImage(source, crop.x, crop.y, crop.width, crop.height, x, y, width, height);
    context.restore();
  };
  const finish = () => new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('이미지를 만들지 못했어요. 다시 시도해 주세요.')), 'image/jpeg', 0.92));
  return { canvas, context, images, text, rounded, picture, finish };
}
const ink = '#2d2933', soft = '#57505e', center = RESULT_IMAGE_WIDTH / 2;
const siteName = SITE_URL.replace(/^https:\/\/|\/$/g, '');

/** Draws the card in this browser. Nothing is uploaded; the caller decides whether to save or share it. */
export async function createResultImage({ animal, gender, top, photo }: ResultImageInput): Promise<Blob> {
  const { canvas, context, images: [character], text, rounded, picture, finish } = await openCard([{ animal, gender }]);
  context.fillStyle = animal.background; context.fillRect(0, 0, canvas.width, canvas.height);
  text('ANIMAL VIBE LAB', center, 180, 34, 750, animal.color);
  text('내 얼굴상은', center, 318, 64, 600, ink);
  text(animal.name, center, 490, 172, 800, animal.color);
  text(animal.headline, center, 578, 42, 500, soft);

  const photoTop = 650, photoHeight = 600;
  if (photo) {
    const width = 450;
    picture(photo.canvas, cropAroundFace(photo.canvas.width, photo.canvas.height, width / photoHeight, photo.face), 80, photoTop, width, photoHeight);
    picture(character, cropAroundFace(character.naturalWidth, character.naturalHeight, width / photoHeight, null), 550, photoTop, width, photoHeight);
    context.fillStyle = '#fff'; context.beginPath(); context.arc(center, photoTop + photoHeight - 80, 68, 0, Math.PI * 2); context.fill();
    context.textBaseline = 'middle'; text(animal.emoji, center, photoTop + photoHeight - 74, 74, 400, ink); context.textBaseline = 'alphabetic';
  } else {
    const width = 450;
    picture(character, cropAroundFace(character.naturalWidth, character.naturalHeight, width / photoHeight, null), center - width / 2, photoTop, width, photoHeight);
  }

  top.forEach(({ score, animal: entry }, index) => {
    const y = 1352 + index * 84;
    text(entry.name, 80, y, 38, index ? 600 : 800, index ? soft : animal.color, 'left');
    text(`${score.percent.toFixed(1)}%`, 1000, y, 38, index ? 600 : 800, index ? soft : animal.color, 'right');
    const track = 520;
    context.fillStyle = '#ffffffb3'; rounded(300, y - 25, track, 22, 11); context.fill();
    context.globalAlpha = index ? 0.5 : 1; context.fillStyle = animal.color; rounded(300, y - 25, Math.max(22, track * score.percent / 100), 22, 11); context.fill(); context.globalAlpha = 1;
  });

  text('너는 어떤 동물상이야?', center, 1672, 50, 750, ink);
  text(siteName, center, 1736, 34, 600, animal.color);

  return finish();
}

/** `other` is the face of the second person when both were cut from the same photo. */
export interface MatchPhoto { canvas: HTMLCanvasElement; face: Box | null; other: Box | null }
export interface MatchImagePerson { animal: Animal; gender: Gender; photo: MatchPhoto | null }

/** The score first, then the two people in the order of their photo. With photos, each animal is a small card on its person. */
export async function createMatchImage(people: [MatchImagePerson, MatchImagePerson]): Promise<Blob> {
  const { canvas, context, images, text, rounded, picture, finish } = await openCard(people);
  const match = matchAnimals(people[0].animal.id, people[1].animal.id);
  const white = '#fff', accent = '#8262c4';
  const framed = (source: CanvasImageSource, crop: Box, x: number, y: number, width: number, height: number, border: number) => {
    context.save(); context.shadowColor = '#6b4b9a38'; context.shadowBlur = 30; context.shadowOffsetY = 10;
    context.fillStyle = white; rounded(x - border, y - border, width + border * 2, height + border * 2, 36 + border); context.fill(); context.restore();
    picture(source, crop, x, y, width, height);
  };
  const background = context.createLinearGradient(0, 0, 0, canvas.height);
  background.addColorStop(0, '#ece3fb'); background.addColorStop(1, '#fdeae8');
  context.fillStyle = background; context.fillRect(0, 0, canvas.width, canvas.height);

  text('우리 궁합', center, 186, 52, 700, soft);
  text(`${match.score}점`, center, 392, 220, 800, accent);
  text(match.title, center, 490, 58, 700, ink);

  const width = 478, height = width / 0.75, top = 560, bottom = top + height;
  people.forEach(({ animal, photo }, index) => {
    const x = index ? 554 : 48, character = images[index];
    const whole = cropAroundFace(character.naturalWidth, character.naturalHeight, 0.75, null);
    if (!photo) {
      framed(character, whole, x, top, width, height, 8);
      text(animal.name, x + width / 2, bottom + 96, 68, 800, ink);
      return;
    }
    framed(photo.canvas, cropBesideOther(photo.canvas.width, photo.canvas.height, 0.75, photo.face, photo.other), x, top, width, height, 8);
    framed(character, whole, x + 14, bottom - 150, 186, 248, 7);
    text(animal.name, x + 222, bottom + 82, 62, 800, ink, 'left');
  });
  context.fillStyle = '#f3a0b4'; context.beginPath(); context.arc(center, top + height * 0.36, 50, 0, Math.PI * 2); context.fill();
  context.lineWidth = 8; context.strokeStyle = white; context.stroke();
  text('♥', center, top + height * 0.36 + 19, 52, 400, white);

  // Breaks between words so a long sentence stays inside the picture.
  context.font = "600 40px LabSans, Pretendard, 'Noto Sans KR', sans-serif";
  const lines = [''];
  for (const word of match.good.split(' ')) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (context.measureText(longer).width <= 940) lines[lines.length - 1] = longer; else lines.push(word);
  }
  lines.forEach((line, index) => text(line, center, 1448 + (index - (lines.length - 1) / 2) * 56, 40, 600, soft));

  context.fillStyle = accent; rounded(center - 330, 1558, 660, 116, 58); context.fill();
  text('너희 둘은 몇 점일까?', center, 1633, 50, 800, white);
  text(siteName, center, 1744, 34, 600, accent);
  return finish();
}
