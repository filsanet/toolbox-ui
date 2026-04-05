import { describe, it, expect } from 'vitest';
import { trimAudio } from './audio-trim';

// codec argument helpers (codecArgsFor) were ffmpeg-specific and have been removed.
// Integration tests for trimAudio live in webcodecs-mux.browser.test.ts.

describe('trimAudio', () => {
  it('is a function', () => {
    expect(typeof trimAudio).toBe('function');
  });
});
