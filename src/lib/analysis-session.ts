export const SCAN_DURATION_MS = 2000;
export const LANDMARK_HOLD_MS = 600;
export const SCAN_PHASES = [
  { id: 'outline', label: '얼굴 윤곽 및 기울기 확인 중…', short: '얼굴 윤곽' },
  { id: 'eyes', label: '눈매 각도·비율 분석 중…', short: '눈매' },
  { id: 'details', label: '코·입 위치와 동물상 비교 중…', short: '코·입' },
] as const;
export type ScanPhase = (typeof SCAN_PHASES)[number]['id'];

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

/** Inference and the minimum presentation time run together. No result survives cancellation. */
export async function runScanAnalysis<T>(task: (signal: AbortSignal) => Promise<T>, {
  signal, onPhase, durationMs = SCAN_DURATION_MS,
}: { signal: AbortSignal; onPhase: (phase: ScanPhase) => void; durationMs?: number }): Promise<T> {
  if (!Number.isFinite(durationMs) || durationMs < 1000 || durationMs > 3000) throw new Error('Scan duration must be 1000–3000 ms');
  if (signal.aborted) throw abortError();
  const session = new AbortController();
  const cancel = () => session.abort();
  signal.addEventListener('abort', cancel, { once: true });
  const timers: ReturnType<typeof setTimeout>[] = [];
  let cancellationListener: (() => void) | undefined;
  try {
    onPhase('outline');
    for (const [index, phase] of SCAN_PHASES.entries()) {
      if (index) timers.push(setTimeout(() => { if (!session.signal.aborted) onPhase(phase.id); }, Math.round(durationMs * index / SCAN_PHASES.length)));
    }
    const resultTask = Promise.resolve().then(() => {
      session.signal.throwIfAborted();
      return task(session.signal);
    }).then(async (result) => {
      session.signal.throwIfAborted();
      // Even a slow first model load leaves time to actually see the detected landmarks.
      await abortableDelay(LANDMARK_HOLD_MS, session.signal);
      return result;
    });
    const cancelled = new Promise<never>((_, reject) => {
      cancellationListener = () => reject(abortError());
      if (session.signal.aborted) cancellationListener();
      else session.signal.addEventListener('abort', cancellationListener, { once: true });
    });
    const [result] = await Promise.race([Promise.all([resultTask, abortableDelay(durationMs, session.signal)]), cancelled]);
    session.signal.throwIfAborted();
    return result;
  } finally {
    if (cancellationListener) session.signal.removeEventListener('abort', cancellationListener);
    session.abort();
    timers.forEach(clearTimeout);
    signal.removeEventListener('abort', cancel);
  }
}
