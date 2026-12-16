import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { abortableDelay, LANDMARK_HOLD_MS, runScanAnalysis, SCAN_DURATION_MS, waitForAnalysisPaint } from '../lib/analysis-session';

beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('minimum scan duration and phase transitions', () => {
  it('keeps a fast result hidden for 2000ms and progresses through all three regions', async () => {
    const controller = new AbortController();
    const onPhase = vi.fn();
    const complete = vi.fn();
    const run = runScanAnalysis(async () => 'result', { signal: controller.signal, onPhase }).then(complete);
    await vi.advanceTimersByTimeAsync(666);
    expect(onPhase.mock.calls.flat()).toEqual(['outline']);
    await vi.advanceTimersByTimeAsync(667);
    expect(onPhase.mock.calls.flat()).toEqual(['outline', 'eyes', 'details']);
    await vi.advanceTimersByTimeAsync(666);
    expect(complete).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await run;
    expect(complete).toHaveBeenCalledExactlyOnceWith('result');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('waits for slow inference and briefly holds its real landmarks before completing', async () => {
    const controller = new AbortController();
    const complete = vi.fn();
    const run = runScanAnalysis(async (signal) => { await abortableDelay(3500, signal); return 'slow'; }, { signal: controller.signal, onPhase: vi.fn() }).then(complete);
    await vi.advanceTimersByTimeAsync(3500 + LANDMARK_HOLD_MS - 1);
    expect(complete).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await run;
    expect(complete).toHaveBeenCalledExactlyOnceWith('slow');
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([1000, 3000])('accepts the %ims presentation boundary', async (durationMs) => {
    const complete = vi.fn();
    const run = runScanAnalysis(async () => true, { signal: new AbortController().signal, onPhase: vi.fn(), durationMs }).then(complete);
    await vi.advanceTimersByTimeAsync(durationMs - 1);
    expect(complete).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await run;
    expect(complete).toHaveBeenCalledExactlyOnceWith(true);
  });

  it.each([999, 3001, NaN, Infinity])('rejects an invalid duration (%s) before starting work', async (durationMs) => {
    const task = vi.fn();
    await expect(runScanAnalysis(task, { signal: new AbortController().signal, onPhase: vi.fn(), durationMs })).rejects.toThrow(/1000/);
    expect(task).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cleans up immediately on detection failure without pretending to have a result', async () => {
    const onPhase = vi.fn();
    await expect(runScanAnalysis(async () => { throw new Error('no face'); }, { signal: new AbortController().signal, onPhase })).rejects.toThrow('no face');
    await vi.advanceTimersByTimeAsync(SCAN_DURATION_MS * 2);
    expect(onPhase.mock.calls.flat()).toEqual(['outline']);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([200, 2100])('cancels at %ims, including after the minimum has passed, while inference is still pending', async (cancelAt) => {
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
