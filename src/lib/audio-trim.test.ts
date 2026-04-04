import { describe, it, expect } from 'vitest';
import { codecArgsFor } from './audio-trim';

describe('codecArgsFor', () => {
  it('returns libmp3lame args for mp3', () => {
    expect(codecArgsFor('mp3')).toEqual(['-c:a', 'libmp3lame', '-q:a', '2']);
  });

  it('returns pcm_s16le args for wav', () => {
    expect(codecArgsFor('wav')).toEqual(['-c:a', 'pcm_s16le']);
  });

  it('returns aac args for aac', () => {
    expect(codecArgsFor('aac')).toEqual(['-c:a', 'aac', '-b:a', '128k']);
  });

  it('returns flac args for flac', () => {
    expect(codecArgsFor('flac')).toEqual(['-c:a', 'flac']);
  });

  it('falls back to stream copy for unknown format', () => {
    expect(codecArgsFor('ogg')).toEqual(['-c:a', 'copy']);
    expect(codecArgsFor('xyz')).toEqual(['-c:a', 'copy']);
    expect(codecArgsFor('')).toEqual(['-c:a', 'copy']);
  });
});
