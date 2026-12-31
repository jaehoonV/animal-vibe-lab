import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { abortableDelay, runScanAnalysis, SCAN_DURATION_MS, SCAN_PHASES, waitForAnalysisPaint } from '../lib/analysis-session';

beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const ALL_PHASES = SCAN_PHASES.map(({ id }) => id);

describe('scan phases', () => {
  it.each([0, 3500])('shows every phase in full after a detection that takes %ims', async (detection) => {
    const onPhase = vi.fn(), complete = vi.fn();
    const run = runScanAnalysis(async (signal) => { await abortableDelay(detection, signal); return 'result'; }, { signal: new AbortController().signal, onPhase }).then(complete);
    if (detection) { await vi.advanceTimersByTimeAsync(detection - 1); expect(onPhase).not.toHaveBeenCalled(); }
    await vi.advanceTimersByTimeAsync(detection ? 1 : 0);
    let shown = 0;
    for (const { durationMs } of SCAN_PHASES) {
      expect(onPhase.mock.calls.flat()).toEqual(ALL_PHASES.slice(0, ++shown));
      await vi.advanceTimersByTimeAsync(durationMs - 1);
      expect(onPhase).toHaveBeenCalledTimes(shown); expect(complete).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
    }
    await run;
    expect(complete).toHaveBeenCalledExactlyOnceWith('result');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cleans up immediately on detection failure without pretending to have a result', async () => {
    const onPhase = vi.fn();
    await expect(runScanAnalysis(async () => { throw new Error('no face'); }, { signal: new AbortController().signal, onPhase })).rejects.toThrow('no face');
    await vi.advanceTimersByTimeAsync(SCAN_DURATION_MS * 2);
    expect(onPhase).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([200, 5000])('cancels at %ims while inference is still pending', async (cancelAt) => {
    const controller = new AbortController();
    const onPhase = vi.fn();
    let resolveTask!: (result: string) => void;
    const task = new Promise<string>((resolve) => { resolveTask = resolve; });
    const run = runScanAnalysis(() => task, { signal: controller.signal, onPhase });
    const rejected = expect(run).rejects.toMatchObject({ name: 'AbortError' });
    await vi.advanceTimersByTimeAsync(cancelAt);
    controller.abort();
    await rejected;
    const phaseCount = onPhase.mock.calls.length;
    resolveTask('stale result');
    await vi.advanceTimersByTimeAsync(5000);
    expect(onPhase).toHaveBeenCalledTimes(phaseCount);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([100, 1600, SCAN_DURATION_MS - 1])('cancels %ims into the presentation', async (cancelAt) => {
    const controller = new AbortController(), onPhase = vi.fn();
    const rejected = expect(runScanAnalysis(async () => 'result', { signal: controller.signal, onPhase })).rejects.toMatchObject({ name: 'AbortError' });
    await vi.advanceTimersByTimeAsync(cancelAt);
    controller.abort();
    await rejected;
    const phaseCount = onPhase.mock.calls.length;
    await vi.advanceTimersByTimeAsync(5000);
    expect(onPhase).toHaveBeenCalledTimes(phaseCount); expect(vi.getTimerCount()).toBe(0);
  });

  it('does not start an already-cancelled session', async () => {
    const controller = new AbortController(); controller.abort();
    const task = vi.fn(); const onPhase = vi.fn();
    await expect(runScanAnalysis(task, { signal: controller.signal, onPhase })).rejects.toMatchObject({ name: 'AbortError' });
    expect(task).not.toHaveBeenCalled(); expect(onPhase).not.toHaveBeenCalled();
  });
});

describe('animation frame cleanup', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', vi.fn((callback: FrameRequestCallback) => setTimeout(() => callback(performance.now()), 16)));
    vi.stubGlobal('cancelAnimationFrame', vi.fn((frame: number) => clearTimeout(frame)));
  });
  it('waits for two paints and releases all frames', async () => {
    const complete = vi.fn();
    const run = waitForAnalysisPaint(new AbortController().signal).then(complete);
    await vi.advanceTimersByTimeAsync(31); expect(complete).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1); await run;
    expect(complete).toHaveBeenCalledOnce(); expect(vi.getTimerCount()).toBe(0);
  });
  it.each([0, 16])('cancels the pending frame after %ims', async (time) => {
    const controller = new AbortController();
    const run = waitForAnalysisPaint(controller.signal);
    const rejected = expect(run).rejects.toMatchObject({ name: 'AbortError' });
    await vi.advanceTimersByTimeAsync(time); controller.abort(); await rejected;
    expect(vi.getTimerCount()).toBe(0);
  });
});
