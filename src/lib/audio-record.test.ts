import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { runCountdown, startElapsedTimer } from './audio-record';

describe('runCountdown', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('calls onTick immediately with the initial count', () => {
    const onTick = vi.fn();
    const onDone = vi.fn();
    runCountdown(5, onTick, onDone);
    expect(onTick).toHaveBeenCalledTimes(1);
    expect(onTick).toHaveBeenCalledWith(5);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('calls onTick with decreasing values each second', () => {
    const ticks: number[] = [];
    runCountdown(3, v => ticks.push(v), vi.fn());

    vi.advanceTimersByTime(1000);
    expect(ticks).toEqual([3, 2]);

    vi.advanceTimersByTime(1000);
    expect(ticks).toEqual([3, 2, 1]);
  });

  it('calls onDone when count reaches 0', () => {
    const onDone = vi.fn();
    runCountdown(2, vi.fn(), onDone);
    expect(onDone).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('does not call onTick with 0 — onDone is called instead', () => {
    const ticks: number[] = [];
    runCountdown(2, v => ticks.push(v), vi.fn());
    vi.advanceTimersByTime(2000);
    expect(ticks).not.toContain(0);
  });

  it('cancel() prevents further ticks and onDone', () => {
    const onTick = vi.fn();
    const onDone = vi.fn();
    const cancel = runCountdown(5, onTick, onDone);

    vi.advanceTimersByTime(1000); // tick to 4
    cancel();
    vi.advanceTimersByTime(5000); // would fire many more ticks

    expect(onTick).toHaveBeenCalledTimes(2); // initial 5 + tick to 4
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe('startElapsedTimer', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('calls onTick with incrementing elapsed seconds', () => {
    const ticks: number[] = [];
    startElapsedTimer(v => ticks.push(v));

    vi.advanceTimersByTime(3000);
    expect(ticks).toEqual([1, 2, 3]);
  });

  it('stop() halts the timer', () => {
    const onTick = vi.fn();
    const stop = startElapsedTimer(onTick);

    vi.advanceTimersByTime(2000);
    stop();
    vi.advanceTimersByTime(3000);

    expect(onTick).toHaveBeenCalledTimes(2);
  });
});
