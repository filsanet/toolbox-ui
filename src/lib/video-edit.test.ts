import { describe, it, expect } from 'vitest';
import { parseTimeStr } from './video-edit';

// videoTrimArgs and videoConvertArgs were ffmpeg-specific helpers and have been removed.
// Integration tests for trimVideo / convertVideo live in webcodecs-mux.browser.test.ts.

describe('parseTimeStr', () => {
  it('parses MM:SS format', () => {
    expect(parseTimeStr('01:30')).toBe(90);
    expect(parseTimeStr('00:45')).toBe(45);
    expect(parseTimeStr('10:00')).toBe(600);
  });

  it('parses HH:MM:SS format', () => {
    expect(parseTimeStr('01:02:03')).toBe(3723);
    expect(parseTimeStr('00:01:30')).toBe(90);
    expect(parseTimeStr('01:00:00')).toBe(3600);
  });

  it('handles zero values', () => {
    expect(parseTimeStr('00:00')).toBe(0);
    expect(parseTimeStr('00:00:00')).toBe(0);
  });
});
