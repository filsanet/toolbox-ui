import { describe, it, expect } from 'vitest';
import { fmt } from './utils';

describe('fmt', () => {
  it('formats bytes under 1 MB as KB', () => {
    expect(fmt(1024)).toBe('1.0 KB');
    expect(fmt(512000)).toBe('500.0 KB');
  });

  it('formats bytes 1 MB and over as MB', () => {
    expect(fmt(1_000_000)).toBe('1.0 MB');
    expect(fmt(2_500_000)).toBe('2.5 MB');
  });
});
