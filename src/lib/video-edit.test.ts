import { describe, it, expect } from 'vitest';
import { videoTrimArgs, videoConvertArgs } from './video-edit';

describe('videoTrimArgs', () => {
  it('returns stream copy for same container', () => {
    expect(videoTrimArgs('mp4', 'mp4')).toEqual(['-c', 'copy']);
    expect(videoTrimArgs('webm', 'webm')).toEqual(['-c', 'copy']);
    expect(videoTrimArgs('mov', 'mov')).toEqual(['-c', 'copy']);
  });

  it('returns libx264 for cross-container → mp4', () => {
    expect(videoTrimArgs('webm', 'mp4')).toEqual(['-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac']);
  });

  it('returns libx264 for cross-container → mov', () => {
    expect(videoTrimArgs('mp4', 'mov')).toEqual(['-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac']);
  });

  it('returns libvpx-vp9 for cross-container → webm', () => {
    expect(videoTrimArgs('mp4', 'webm')).toEqual([
      '-c:v', 'libvpx-vp9', '-crf', '33', '-b:v', '0', '-speed', '4', '-c:a', 'libopus',
    ]);
  });
});

describe('videoConvertArgs', () => {
  it('returns libx264 medium for mp4 balanced', () => {
    expect(videoConvertArgs('mp4', 'balanced')).toEqual(['-c:v', 'libx264', '-preset', 'medium', '-c:a', 'aac']);
  });

  it('returns libx264 ultrafast for mp4 fast', () => {
    expect(videoConvertArgs('mp4', 'fast')).toEqual(['-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac']);
  });

  it('returns libx264 slow for mp4 high', () => {
    expect(videoConvertArgs('mp4', 'high')).toEqual(['-c:v', 'libx264', '-preset', 'slow', '-c:a', 'aac']);
  });

  it('returns libx264 for mov (same codec as mp4)', () => {
    expect(videoConvertArgs('mov', 'balanced')).toEqual(['-c:v', 'libx264', '-preset', 'medium', '-c:a', 'aac']);
  });

  it('returns libvpx-vp9 speed=4 for webm balanced', () => {
    expect(videoConvertArgs('webm', 'balanced')).toEqual([
      '-c:v', 'libvpx-vp9', '-crf', '33', '-b:v', '0', '-speed', '4', '-c:a', 'libopus',
    ]);
  });

  it('returns libvpx-vp9 speed=8 for webm fast', () => {
    expect(videoConvertArgs('webm', 'fast')).toEqual([
      '-c:v', 'libvpx-vp9', '-crf', '33', '-b:v', '0', '-speed', '8', '-c:a', 'libopus',
    ]);
  });

  it('returns libvpx-vp9 speed=1 for webm high', () => {
    expect(videoConvertArgs('webm', 'high')).toEqual([
      '-c:v', 'libvpx-vp9', '-crf', '33', '-b:v', '0', '-speed', '1', '-c:a', 'libopus',
    ]);
  });

  it('falls back to stream copy for unknown format', () => {
    expect(videoConvertArgs('mkv', 'balanced')).toEqual(['-c', 'copy']);
  });
});
