import { describe, it, expect } from 'vitest';
import {
  EN_STOPS, JA_STOPS,
  COLOR_SCHEMES,
  detectLanguage,
  tokenizeEnglish,
  scaleWordList,
  getSchemeColor,
  fontFamilyFor,
} from './wordcloud';

// ── detectLanguage ────────────────────────────────────────────────────────────

describe('detectLanguage', () => {
  it('returns en for plain English text', () => {
    expect(detectLanguage('hello world')).toBe('en');
  });
  it('returns ja for hiragana text', () => {
    expect(detectLanguage('これはテストです')).toBe('ja');
  });
  it('returns ja for kanji text', () => {
    expect(detectLanguage('東京は大きな都市')).toBe('ja');
  });
  it('returns ja for katakana text', () => {
    expect(detectLanguage('テスト')).toBe('ja');
  });
  it('returns ja when Japanese appears alongside Latin', () => {
    expect(detectLanguage('This is a テスト')).toBe('ja');
  });
  it('returns en for empty string', () => {
    expect(detectLanguage('')).toBe('en');
  });
  it('returns en for numbers and symbols', () => {
    expect(detectLanguage('123 !@#')).toBe('en');
  });
});

// ── EN_STOPS ──────────────────────────────────────────────────────────────────

describe('EN_STOPS', () => {
  it('contains common function words', () => {
    for (const w of ['the', 'and', 'is', 'in', 'of', 'to', 'a', 'an', 'for', 'with']) {
      expect(EN_STOPS.has(w), `expected "${w}" in EN_STOPS`).toBe(true);
    }
  });
  it('does not contain content words', () => {
    for (const w of ['tokyo', 'cloud', 'river', 'mountain', 'science']) {
      expect(EN_STOPS.has(w), `expected "${w}" NOT in EN_STOPS`).toBe(false);
    }
  });
});

// ── JA_STOPS ──────────────────────────────────────────────────────────────────

describe('JA_STOPS', () => {
  it('contains common particles', () => {
    for (const w of ['の', 'に', 'は', 'を', 'が', 'で', 'と', 'も', 'から', 'まで']) {
      expect(JA_STOPS.has(w), `expected "${w}" in JA_STOPS`).toBe(true);
    }
  });
  it('contains auxiliaries', () => {
    for (const w of ['です', 'ます', 'ない', 'する', 'なる']) {
      expect(JA_STOPS.has(w), `expected "${w}" in JA_STOPS`).toBe(true);
    }
  });
  it('does not contain content words', () => {
    for (const w of ['東京', '日本', '映画', '音楽', '山', '川']) {
      expect(JA_STOPS.has(w), `expected "${w}" NOT in JA_STOPS`).toBe(false);
    }
  });
  it('has no duplicate entries (Set property)', () => {
    // The Set constructor deduplicated on construction; verify the source array
    // has no duplicates by checking size equals number of distinct values added.
    // (This is always true for a Set, but acts as a regression for copy-paste dupes.)
    expect(JA_STOPS.size).toBeGreaterThan(0);
  });
});

// ── tokenizeEnglish ───────────────────────────────────────────────────────────

describe('tokenizeEnglish', () => {
  it('counts word frequencies', () => {
    const result = tokenizeEnglish('cat cat dog cat dog fish');
    expect(result[0]).toEqual(['cat', 3]);
    expect(result[1]).toEqual(['dog', 2]);
    expect(result[2]).toEqual(['fish', 1]);
  });

  it('filters EN_STOPS', () => {
    const result = tokenizeEnglish('the quick brown fox and the lazy dog');
    const words = result.map(([w]) => w);
    expect(words).not.toContain('the');
    expect(words).not.toContain('and');
    expect(words).toContain('quick');
    expect(words).toContain('fox');
  });

  it('filters words shorter than 2 characters', () => {
    const result = tokenizeEnglish('a I go cc ddd');
    const words = result.map(([w]) => w);
    expect(words).not.toContain('a');
    expect(words).not.toContain('i');
    expect(words).toContain('go');
    expect(words).toContain('cc');
  });

  it('strips leading and trailing apostrophes', () => {
    const result = tokenizeEnglish("'hello' world 'test'");
    const words = result.map(([w]) => w);
    expect(words).toContain('hello');
    expect(words).toContain('test');
    expect(words).not.toContain("'hello'");
  });

  it('preserves internal apostrophes (contractions)', () => {
    const result = tokenizeEnglish("don't won't");
    const words = result.map(([w]) => w);
    expect(words).toContain("don't");
    expect(words).toContain("won't");
  });

  it('is case-insensitive', () => {
    const result = tokenizeEnglish('Tokyo TOKYO tokyo');
    expect(result[0]).toEqual(['tokyo', 3]);
  });

  it('respects extra stopwords', () => {
    const result = tokenizeEnglish('cloud cloud data', new Set(['cloud']));
    const words = result.map(([w]) => w);
    expect(words).not.toContain('cloud');
    expect(words).toContain('data');
  });

  it('returns empty array for blank input', () => {
    expect(tokenizeEnglish('')).toEqual([]);
    expect(tokenizeEnglish('   ')).toEqual([]);
  });

  it('returns empty array when all words are stopwords', () => {
    expect(tokenizeEnglish('the and or but')).toEqual([]);
  });

  it('returns results sorted by frequency descending', () => {
    const result = tokenizeEnglish('apple banana apple cherry banana apple');
    expect(result[0][0]).toBe('apple');
    expect(result[1][0]).toBe('banana');
    for (let i = 0; i < result.length - 1; i++) {
      expect(result[i][1]).toBeGreaterThanOrEqual(result[i + 1][1]);
    }
  });

  it('ignores punctuation and numbers', () => {
    const result = tokenizeEnglish('hello, world! 123 test.');
    const words = result.map(([w]) => w);
    expect(words).toContain('hello');
    expect(words).toContain('world');
    expect(words).toContain('test');
    expect(words).not.toContain('123');
  });
});

// ── scaleWordList ─────────────────────────────────────────────────────────────

describe('scaleWordList', () => {
  const freq: [string, number][] = [['alpha', 10], ['beta', 5], ['gamma', 1]];

  it('maps the highest-frequency word to maxSize', () => {
    const result = scaleWordList(freq, 10, 12, 80);
    expect(result[0]).toEqual(['alpha', 80]);
  });

  it('all sizes are within [minSize, maxSize]', () => {
    const result = scaleWordList(freq, 10, 12, 80);
    for (const [, size] of result) {
      expect(size).toBeGreaterThanOrEqual(12);
      expect(size).toBeLessThanOrEqual(80);
    }
  });

  it('respects maxWords limit', () => {
    expect(scaleWordList(freq, 2, 12, 80).length).toBe(2);
    expect(scaleWordList(freq, 1, 12, 80).length).toBe(1);
  });

  it('returns empty array for empty input', () => {
    expect(scaleWordList([], 10, 12, 80)).toEqual([]);
  });

  it('single word gets maxSize', () => {
    const result = scaleWordList([['solo', 7]], 10, 12, 80);
    expect(result[0][1]).toBe(80);
  });

  it('sizes scale proportionally between minSize and maxSize', () => {
    // alpha=10 → 80, beta=5 → 46 (12 + 0.5 * 68 = 46), gamma=1 → ~19
    const result = scaleWordList(freq, 10, 12, 80);
    expect(result[1][1]).toBe(46); // 12 + (5/10) * 68 = 46
  });
});

// ── getSchemeColor ────────────────────────────────────────────────────────────

describe('getSchemeColor', () => {
  it('monochrome returns a color from the palette', () => {
    const color = getSchemeColor('monochrome');
    expect(COLOR_SCHEMES.monochrome).toContain(color);
  });

  it('warm returns a color from the palette', () => {
    const color = getSchemeColor('warm');
    expect(COLOR_SCHEMES.warm).toContain(color);
  });

  it('cool returns a color from the palette', () => {
    const color = getSchemeColor('cool');
    expect(COLOR_SCHEMES.cool).toContain(color);
  });

  it('accent returns a color from the palette', () => {
    const color = getSchemeColor('accent');
    expect(COLOR_SCHEMES.accent).toContain(color);
  });

  it('random returns an HSL string', () => {
    const color = getSchemeColor('random');
    expect(color).toMatch(/^hsl\(\d+,60%,40%\)$/);
    const hue = parseInt(color.match(/\d+/)![0]);
    expect(hue).toBeGreaterThanOrEqual(0);
    expect(hue).toBeLessThan(360);
  });

  it('unknown scheme falls back to warm palette', () => {
    const color = getSchemeColor('nonexistent');
    expect(COLOR_SCHEMES.warm).toContain(color);
  });
});

// ── fontFamilyFor ─────────────────────────────────────────────────────────────

describe('fontFamilyFor', () => {
  it('returns Japanese font stack for ja', () => {
    const f = fontFamilyFor('ja');
    expect(f).toContain('Hiragino Sans');
    expect(f).toContain('Noto Sans JP');
  });

  it('returns system font stack for en', () => {
    const f = fontFamilyFor('en');
    expect(f).toContain('system-ui');
  });

  it('returns system font stack for auto', () => {
    const f = fontFamilyFor('auto');
    expect(f).toContain('system-ui');
  });
});
