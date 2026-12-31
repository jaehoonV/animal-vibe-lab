import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import { averageMeasurements, measureFace, uprightFace, type Measurements } from './geometry';
import type { Gender } from '../data/animals';
import { chooseCharacter, loadGenderModel, readGender } from './gender';
import { abortableDelay, waitForAnalysisPaint } from './analysis-session';
import type { FaceScanData } from './scan-geometry';
import type { Box } from './result-image';
import { distinctPeople, fromTile, MAX_PEOPLE, needsTiles, searchTiles, type Landmarks } from './people';

let modelPromise: Promise<FaceLandmarker> | null = null;
async function loadLandmarker(): Promise<FaceLandmarker> {
  if (!modelPromise) {
    modelPromise = (async () => {
      const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
      const base = new URL(import.meta.env.BASE_URL, document.baseURI);
      const fileset = await FilesetResolver.forVisionTasks(new URL('wasm', base).href);
      return FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: new URL('models/face_landmarker.task', base).href, delegate: 'CPU' },
        runningMode: 'IMAGE',
        numFaces: MAX_PEOPLE,
        outputFaceBlendshapes: true,
        minFaceDetectionConfidence: 0.5,
        minFacePresenceConfidence: 0.5,
        outputFacialTransformationMatrixes: false,
      });
    })().catch((error: unknown) => {
      modelPromise = null;
      console.error('Local face model initialization failed', error);
      throw new Error('분석 모델을 불러오지 못했어요. 페이지를 새로고침한 뒤 다시 시도해 주세요.');
    });
  }
  return modelPromise;
}

/** Each face is read again from upright close-ups this many face sizes wide; one reading of a small face is too rough. */
const CLOSE_UPS = [2, 2.5, 3];
const CLOSE_UP_PIXELS = 512;

function smileStrength(categories?: readonly { categoryName: string; score: number }[]): number {
  const strength = (name: string) => categories?.find((item) => item.categoryName === name)?.score ?? 0;
  return Math.min(1, Math.max(0, (strength('mouthSmileLeft') + strength('mouthSmileRight')) / 2));
}

/** The same face gives nearly the same numbers however small, tilted or off-centre it is in the photo. */
function measureCloseUp(model: FaceLandmarker, photo: HTMLCanvasElement, landmarks: Landmarks, fallbackSmile: number): Measurements {
  const { width, height } = photo;
  const face = uprightFace(landmarks, width, height);
  const readings: Measurements[] = [];
  for (const share of CLOSE_UPS) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = CLOSE_UP_PIXELS;
    const context = canvas.getContext('2d');
    if (!context) break;
    const scale = CLOSE_UP_PIXELS / (face.size * share);
    context.fillStyle = '#808080'; context.fillRect(0, 0, CLOSE_UP_PIXELS, CLOSE_UP_PIXELS);
    context.translate(CLOSE_UP_PIXELS / 2, CLOSE_UP_PIXELS / 2); context.scale(scale, scale); context.translate(-face.x, -face.y); context.rotate(-face.roll);
    context.drawImage(photo, 0, 0);
    const offset = (found: Landmarks) => Math.hypot(found[1].x - 0.5, found[1].y - 0.5);
    // A neighbour can be in the close-up too; only the face in the middle counts.
    const { faceLandmarks, faceBlendshapes } = model.detect(canvas);
    const centred = faceLandmarks.map((found, index) => ({ found, index })).filter(({ found }) => offset(found) < 0.5 / share).sort((a, b) => offset(a.found) - offset(b.found))[0];
    if (centred) readings.push({ ...measureFace(centred.found, CLOSE_UP_PIXELS, CLOSE_UP_PIXELS), smile: smileStrength(faceBlendshapes[centred.index]?.categories) });
  }
  const whole = { ...measureFace(landmarks, width, height), smile: fallbackSmile };
  return { ...(readings.length ? averageMeasurements(readings) : whole), roll: whole.roll };
}

/** How much longer than the face model the small character model may take. */
const GENDER_WAIT_MS = 4000;

/** `gender` is only a suggestion for the character, and null when the photo is not clear enough. */
export interface FaceResult { measurements: Measurements; box: Box; gender: Gender | null }

/** Finds and measures every person in the photo, from left to right. */
export async function analyzeFaces(canvas: HTMLCanvasElement, onReady: () => void, signal: AbortSignal): Promise<{ faces: FaceResult[]; scans: FaceScanData[] }> {
  // Both files load side by side, but only the face model is worth waiting for.
  const genderLoading = loadGenderModel();
  const model = await loadLandmarker();
  signal.throwIfAborted();
  onReady();
  await waitForAnalysisPaint(signal);
  signal.throwIfAborted();
  const { width, height } = canvas;
  const initial = model.detect(canvas);
  const detected: Landmarks[] = initial.faceLandmarks;
  const smiles = new Map<Landmarks, number>(detected.map((face, index) => [face, smileStrength(initial.faceBlendshapes[index]?.categories)]));
  if (needsTiles(detected, width, height)) {
    for (const tile of searchTiles(width, height)) {
      // Detection blocks the page, so let the scan animate and a cancel through between tiles.
      await abortableDelay(0, signal);
      const part = document.createElement('canvas');
      part.width = tile.width; part.height = tile.height;
      part.getContext('2d')?.drawImage(canvas, tile.x, tile.y, tile.width, tile.height, 0, 0, tile.width, tile.height);
      const found = model.detect(part);
      for (const [index, face] of found.faceLandmarks.entries()) {
        const whole = fromTile(face, tile, width, height);
        if (whole) { detected.push(whole); smiles.set(whole, smileStrength(found.faceBlendshapes[index]?.categories)); }
      }
    }
  }
  const people = distinctPeople(detected, width, height);
  if (!people.length) throw new Error('얼굴을 찾지 못했어요. 얼굴이 밝고 선명하게 나온 정면 사진을 올려 주세요.');
  const { FaceLandmarker } = await import('@mediapipe/tasks-vision');
  signal.throwIfAborted();
  const connections: FaceScanData['connections'] = {
    outline: FaceLandmarker.FACE_LANDMARKS_FACE_OVAL,
    eyes: [...FaceLandmarker.FACE_LANDMARKS_LEFT_EYE, ...FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE, ...FaceLandmarker.FACE_LANDMARKS_LEFT_EYEBROW, ...FaceLandmarker.FACE_LANDMARKS_RIGHT_EYEBROW],
    nose: [{ start: 168, end: 6 }, { start: 6, end: 4 }, { start: 4, end: 2 }, { start: 98, end: 2 }, { start: 2, end: 327 }],
    mouth: FaceLandmarker.FACE_LANDMARKS_LIPS,
    mesh: FaceLandmarker.FACE_LANDMARKS_TESSELATION,
  };
  // A download that hangs must not hold up the result: without this model the person simply chooses the character.
  const genderModel = await Promise.race([genderLoading, abortableDelay(GENDER_WAIT_MS, signal).then(() => null)]);
  const faces: FaceResult[] = [], scans: FaceScanData[] = [];
  let failure: unknown;
  for (const { landmarks, box } of people) {
    // One unreadable face must not hide everyone else's result.
    await abortableDelay(0, signal);
    try { const measurements = measureCloseUp(model, canvas, landmarks, smiles.get(landmarks) ?? 0); faces.push({ measurements, box, gender: genderModel && chooseCharacter(readGender(genderModel, canvas, landmarks)) }); scans.push({ landmarks: landmarks.map(({ x, y }) => ({ x, y })), connections, measurements }); } catch (cause) { failure = cause; }
  }
  if (!faces.length) throw failure;
  return { faces, scans };
}
