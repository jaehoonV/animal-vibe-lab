/** Shown one after another once the face has been found, so a slow first model load never skips a step. */
export const SCAN_PHASES = [
  { id: 'mesh', label: '얼굴 전체를 촘촘히 살펴보는 중…', durationMs: 900 },
  { id: 'outline', label: '얼굴 윤곽 살펴보는 중…', durationMs: 600 },
  { id: 'eyes', label: '눈매 각도와 비율 살펴보는 중…', durationMs: 700 },
  { id: 'nose', label: '코 길이 살펴보는 중…', durationMs: 500 },
  { id: 'mouth', label: '입 너비 살펴보는 중…', durationMs: 500 },
  { id: 'done', label: '닮은 동물상을 찾았어요!', durationMs: 300 },
] as const;
export type ScanPhase = (typeof SCAN_PHASES)[number]['id'];
export const SCAN_DURATION_MS = SCAN_PHASES.reduce((total, { durationMs }) => total + durationMs, 0);

function abortError(): DOMException { return new DOMException('Analysis cancelled', 'AbortError'); }

export function abortableDelay(duration: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const cancel = () => { clearTimeout(timer); reject(abortError()); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', cancel); resolve(); }, duration);
    signal.addEventListener('abort', cancel, { once: true });
  });
}

/** Let the overlay paint before MediaPipe's synchronous detector; both frames are cancellable. */
export function waitForAnalysisPaint(signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    let frame: number;
    const cancel = () => { cancelAnimationFrame(frame); reject(abortError()); };
    signal.addEventListener('abort', cancel, { once: true });
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => { signal.removeEventListener('abort', cancel); resolve(); });
    });
  });
}

/** Finds the faces first, then presents every phase in full. No result survives cancellation. */
export async function runScanAnalysis<T>(task: (signal: AbortSignal) => Promise<T>, { signal, onPhase }: { signal: AbortSignal; onPhase: (phase: ScanPhase) => void }): Promise<T> {
  if (signal.aborted) throw abortError();
  let cancel!: () => void;
  const cancelled = new Promise<never>((_, reject) => { cancel = () => reject(abortError()); });
  signal.addEventListener('abort', cancel, { once: true });
  try {
    const result = await Promise.race([task(signal), cancelled]);
    for (const { id, durationMs } of SCAN_PHASES) {
      if (signal.aborted) throw abortError();
      onPhase(id);
      await abortableDelay(durationMs, signal);
    }
    return result;
  } finally { signal.removeEventListener('abort', cancel); }
}
