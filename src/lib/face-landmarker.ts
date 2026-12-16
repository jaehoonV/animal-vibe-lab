import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import { measureFace, type Measurements } from './geometry';
import { waitForAnalysisPaint } from './analysis-session';
import type { FaceScanData } from './scan-geometry';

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
        numFaces: 5,
        minFaceDetectionConfidence: 0.5,
        minFacePresenceConfidence: 0.5,
        outputFaceBlendshapes: false,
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

export async function analyzeFace(canvas: HTMLCanvasElement, onReady: () => void, signal: AbortSignal): Promise<{ measurements: Measurements; scan: FaceScanData }> {
  const model = await loadLandmarker();
  signal.throwIfAborted();
  onReady();
  await waitForAnalysisPaint(signal);
  signal.throwIfAborted();
  const detection = model.detect(canvas);
  if (detection.faceLandmarks.length === 0) throw new Error('얼굴을 찾지 못했어요. 얼굴이 밝고 선명하게 나온 정면 사진을 올려 주세요.');
  if (detection.faceLandmarks.length > 1) throw new Error('여러 얼굴이 보여요. 정확한 비교를 위해 한 명만 나온 사진을 올려 주세요.');
  const { FaceLandmarker } = await import('@mediapipe/tasks-vision');
  signal.throwIfAborted();
  const landmarks = detection.faceLandmarks[0].map(({ x, y }) => ({ x, y }));
  return {
    measurements: measureFace(landmarks, canvas.width, canvas.height),
    scan: {
      landmarks,
      connections: {
        outline: FaceLandmarker.FACE_LANDMARKS_FACE_OVAL,
        eyes: [...FaceLandmarker.FACE_LANDMARKS_LEFT_EYE, ...FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE, ...FaceLandmarker.FACE_LANDMARKS_LEFT_EYEBROW, ...FaceLandmarker.FACE_LANDMARKS_RIGHT_EYEBROW],
        details: [...FaceLandmarker.FACE_LANDMARKS_LIPS, { start: 168, end: 6 }, { start: 6, end: 4 }, { start: 4, end: 2 }, { start: 98, end: 2 }, { start: 2, end: 327 }],
      },
    },
  };
}
