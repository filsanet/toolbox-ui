import { describe, it, expect } from 'vitest';
import { computeRmsBars } from './audio-waveform';

describe('computeRmsBars', () => {
  it('returns a Float32Array with length equal to numBars', () => {
    const data = new Float32Array(1000).fill(0.5);
    const result = computeRmsBars(data, 50);
    expect(result).toBeInstanceOf(Float32Array);
    expect(result.length).toBe(50);
  });

  it('returns 0 for silence (all zeros)', () => {
    const data = new Float32Array(1000);
    const result = computeRmsBars(data, 10);
    for (const v of result) expect(v).toBe(0);
  });

  it('returns ~1 for full-scale signal (all +1)', () => {
    const data = new Float32Array(1000).fill(1);
    const result = computeRmsBars(data, 10);
    for (const v of result) expect(v).toBeCloseTo(1, 5);
  });

  it('returns ~1 for full-scale signal (all -1)', () => {
    const data = new Float32Array(1000).fill(-1);
    const result = computeRmsBars(data, 10);
    for (const v of result) expect(v).toBeCloseTo(1, 5);
  });

  it('handles numBars larger than sample count without throwing', () => {
    const data = new Float32Array(4).fill(0.5);
    const result = computeRmsBars(data, 10);
    expect(result.length).toBe(10);
    for (const v of result) expect(v).toBeGreaterThanOrEqual(0);
  });

  it('handles numBars = 1', () => {
    const data = new Float32Array(100).fill(0.5);
    const result = computeRmsBars(data, 1);
    expect(result.length).toBe(1);
    expect(result[0]).toBeCloseTo(0.5, 3);
  });
});
