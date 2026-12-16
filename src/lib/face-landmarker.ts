import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import { averageMeasurements, measureFace, uprightFace, type Measurements } from './geometry';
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
        outputFaceBlendshapes: false,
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

/** The same face gives nearly the same numbers however small, tilted or off-centre it is in the photo. */
function measureCloseUp(model: FaceLandmarker, photo: HTMLCanvasElement, landmarks: Landmarks): Measurements {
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
    const centred = model.detect(canvas).faceLandmarks.filter((found) => offset(found) < 0.5 / share).sort((a, b) => offset(a) - offset(b))[0];
    if (centred) readings.push(measureFace(centred, CLOSE_UP_PIXELS, CLOSE_UP_PIXELS));
  }
  const whole = measureFace(landmarks, width, height);
  return { ...(readings.length ? averageMeasurements(readings) : whole), roll: whole.roll };
}

export interface FaceResult { measurements: Measurements; box: Box }

/** Finds and measures every person in the photo, from left to right. */
export async function analyzeFaces(canvas: HTMLCanvasElement, onReady: () => void, signal: AbortSignal): Promise<{ faces: FaceResult[]; scans: FaceScanData[] }> {
  const model = await loadLandmarker();
  signal.throwIfAborted();
  onReady();
  await waitForAnalysisPaint(signal);
  signal.throwIfAborted();
  const { width, height } = canvas;
  const detected: Landmarks[] = model.detect(canvas).faceLandmarks;
  if (needsTiles(detected, width, height)) {
    for (const tile of searchTiles(width, height)) {
      // Detection blocks the page, so let the scan animate and a cancel through between tiles.
      await abortableDelay(0, signal);
      const part = document.createElement('canvas');
      part.width = tile.width; part.height = tile.height;
      part.getContext('2d')?.drawImage(canvas, tile.x, tile.y, tile.width, tile.height, 0, 0, tile.width, tile.height);
      for (const face of model.detect(part).faceLandmarks) { const whole = fromTile(face, tile, width, height); if (whole) detected.push(whole); }
    }
  }
  const people = distinctPeople(detected, width, height);
  if (!people.length) throw new Error('얼굴을 찾지 못했어요. 얼굴이 밝고 선명하게 나온 정면 사진을 올려 주세요.');
  const { FaceLandmarker } = await import('@mediapipe/tasks-vision');
  signal.throwIfAborted();
  const connections: FaceScanData['connections'] = {
    outline: FaceLandmarker.FACE_LANDMARKS_FACE_OVAL,
    eyes: [...FaceLandmarker.FACE_LANDMARKS_LEFT_EYE, ...FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE, ...FaceLandmarker.FACE_LANDMARKS_LEFT_EYEBROW, ...FaceLandmarker.FACE_LANDMARKS_RIGHT_EYEBROW],
    details: [...FaceLandmarker.FACE_LANDMARKS_LIPS, { start: 168, end: 6 }, { start: 6, end: 4 }, { start: 4, end: 2 }, { start: 98, end: 2 }, { start: 2, end: 327 }],
  };
  const faces: FaceResult[] = [], scans: FaceScanData[] = [];
  let failure: unknown;
  for (const { landmarks, box } of people) {
    // One unreadable face must not hide everyone else's result.
    await abortableDelay(0, signal);
    try { faces.push({ measurements: measureCloseUp(model, canvas, landmarks), box }); scans.push({ landmarks: landmarks.map(({ x, y }) => ({ x, y })), connections }); } catch (cause) { failure = cause; }
  }
  if (!faces.length) throw failure;
  return { faces, scans };
}
