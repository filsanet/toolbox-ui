/**
 * Browser tests for wordcloud.ts functions that rely on Intl.Segmenter with
 * full Japanese ICU data — guaranteed in Chromium but not in Node.js builds
 * that ship with small-icu.
 */
import { describe, it, expect } from 'vitest';
import { tokenizeJapanese, tokenize } from './wordcloud';

// ── tokenizeJapanese ──────────────────────────────────────────────────────────

describe('tokenizeJapanese (Intl.Segmenter)', () => {
  it('extracts content words and counts frequency', () => {
    // 東京 appears 3×, 大阪 1× — both should be extracted
    const result = tokenizeJapanese('東京東京東京大阪');
    const words = result.map(([w]) => w);
    expect(words).toContain('東京');
    expect(words).toContain('大阪');
    expect(result[0]).toEqual(['東京', 3]);
  });

  it('filters JA_STOPS particles', () => {
    // Common particles that Intl.Segmenter may return as isWordLike
    const result = tokenizeJapanese('東京のです東京');
    const words = result.map(([w]) => w);
    expect(words).not.toContain('の');
    expect(words).not.toContain('です');
    expect(words).toContain('東京');
  });

  it('handles a realistic Japanese sentence', () => {
    // 「東京は日本の首都です」 = "Tokyo is the capital of Japan"
    const result = tokenizeJapanese('東京は日本の首都です東京');
    const words = result.map(([w]) => w);
    expect(words).toContain('東京');
    expect(words).toContain('日本');
    expect(words).toContain('首都');
    // Particles/auxiliaries must be absent
    expect(words).not.toContain('は');
    expect(words).not.toContain('の');
    expect(words).not.toContain('です');
  });

  it('includes meaningful single-kanji words', () => {
    // Single-kanji content words must NOT be dropped (no min-length filter).
    // Use newline-separated input so the segmenter treats each as a distinct token.
    const result = tokenizeJapanese('山\n山\n川\n川\n川');
    const words = result.map(([w]) => w);
    expect(words).toContain('山');
    expect(words).toContain('川');
    expect(result.find(([w]) => w === '川')?.[1]).toBe(3);
  });

  it('respects extra stopwords parameter', () => {
    const result = tokenizeJapanese('東京東京大阪', new Set(['東京']));
    const words = result.map(([w]) => w);
    expect(words).not.toContain('東京');
    expect(words).toContain('大阪');
  });

  it('returns empty array for blank input', () => {
    expect(tokenizeJapanese('')).toEqual([]);
    expect(tokenizeJapanese('   ')).toEqual([]);
  });

  it('returns results sorted by frequency descending', () => {
    const result = tokenizeJapanese('東京東京東京大阪大阪京都');
    for (let i = 0; i < result.length - 1; i++) {
      expect(result[i][1]).toBeGreaterThanOrEqual(result[i + 1][1]);
    }
  });

  it('handles mixed Japanese and Latin (segments both)', () => {
    // Intl.Segmenter('ja') segments the full string; Latin words are also isWordLike
    const result = tokenizeJapanese('東京Tokyo東京');
    const words = result.map(([w]) => w);
    expect(words).toContain('東京');
  });
});

// ── tokenize (routing) ────────────────────────────────────────────────────────

describe('tokenize routing (browser)', () => {
  it('lang=ja routes to Japanese tokenizer', () => {
    const result = tokenize('東京東京大阪', 'ja');
    expect(result[0][0]).toBe('東京');
    expect(result[0][1]).toBe(2);
  });

  it('lang=auto detects Japanese and tokenizes correctly', () => {
    const result = tokenize('東京東京大阪', 'auto');
    expect(result[0][0]).toBe('東京');
  });

  it('lang=en routes to English tokenizer even for Japanese input', () => {
    // EN tokenizer matches /[a-z']+/ — no Japanese chars match, returns empty
    const result = tokenize('東京東京', 'en');
    expect(result).toEqual([]);
  });

  it('lang=auto detects English for Latin-only text', () => {
    const result = tokenize('cloud cloud data science', 'auto');
    expect(result[0][0]).toBe('cloud');
    expect(result[0][1]).toBe(2);
  });
});
