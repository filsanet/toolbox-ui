// ── Types ─────────────────────────────────────────────────────────────────────

export type WordFreq = [string, number][];
export type Lang = 'en' | 'ja' | 'auto';

// ── Stop words ────────────────────────────────────────────────────────────────

export const EN_STOPS = new Set([
  'the','and','is','in','it','of','to','a','an','that','this','was','for',
  'on','are','with','as','at','be','by','from','or','but','not','have',
  'had','has','he','she','they','we','you','i','his','her','their','its',
  'my','your','our','been','will','do','did','does','so','if','up','out',
  'about','what','which','who','when','there','can','would','could','should',
  'may','might','than','then','just','also','more','all','any','some',
]);

// Particles, auxiliaries, and common light nouns to exclude.
// Intl.Segmenter marks true particles as isWordLike:false in V8, but auxiliaries
// (です, ます, etc.) can come back as isWordLike:true — keep them in the set.
export const JA_STOPS = new Set([
  // particles
  'の','に','は','を','が','で','と','も','から','まで','より','へ','か',
  // sentence-final / conjunctive particles
  'な','ね','よ','わ','さ','ば','けど','て','し',
  // auxiliaries / light verbs
  'だ','です','ます','ません','ない','ある','いる','する','なる',
  'れる','られる','せる','させる',
  // common light-noun stopwords
  'こと','もの','ところ','ため','よう','とき','ほう','なか',
  // compound conjunctions
  'ので','のに','という','ように','ために',
]);

// ── Color schemes ─────────────────────────────────────────────────────────────

export const COLOR_SCHEMES: Record<string, string[]> = {
  monochrome: ['#111','#333','#555','#777','#999'],
  warm:       ['#ca2420','#e05c2a','#e8942e','#c97520','#8b4513'],
  cool:       ['#1a6b9a','#2e86c1','#1abc9c','#16a085','#2980b9'],
  accent:     ['#ca2420','#a81e1b','#d94340','#e06360'],
  random:     [],
};

export function getSchemeColor(scheme: string): string {
  if (scheme === 'random') return `hsl(${Math.floor(Math.random() * 360)},60%,40%)`;
  const palette = COLOR_SCHEMES[scheme] ?? COLOR_SCHEMES.warm;
  return palette[Math.floor(Math.random() * palette.length)];
}

// ── Language detection ────────────────────────────────────────────────────────

export function detectLanguage(text: string): 'en' | 'ja' {
  return /[\u3040-\u30ff\u4e00-\u9fff]/.test(text) ? 'ja' : 'en';
}

// ── Tokenization ──────────────────────────────────────────────────────────────

export function tokenizeEnglish(text: string, extraStops: Set<string> = new Set()): WordFreq {
  const freq: Record<string, number> = {};
  const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
  for (const w of words) {
    const clean = w.replace(/^'+|'+$/g, '');
    if (clean.length < 2) continue;
    if (EN_STOPS.has(clean) || extraStops.has(clean)) continue;
    freq[clean] = (freq[clean] ?? 0) + 1;
  }
  return Object.entries(freq).sort((a, b) => b[1] - a[1]);
}

/**
 * Tokenize Japanese text using the browser-native Intl.Segmenter.
 * No min-length filter — single kanji (e.g. 愛, 人, 山) are meaningful.
 * Relies on isWordLike + JA_STOPS for filtering.
 */
export function tokenizeJapanese(text: string, extraStops: Set<string> = new Set()): WordFreq {
  const freq: Record<string, number> = {};
  const segmenter = new Intl.Segmenter('ja', { granularity: 'word' });
  for (const { segment, isWordLike } of segmenter.segment(text)) {
    if (!isWordLike) continue;
    if (segment.length < 2) continue;
    if (JA_STOPS.has(segment) || extraStops.has(segment)) continue;
    freq[segment] = (freq[segment] ?? 0) + 1;
  }
  return Object.entries(freq).sort((a, b) => b[1] - a[1]);
}

export function tokenize(text: string, lang: Lang, extraStops: Set<string> = new Set()): WordFreq {
  const resolved = lang === 'auto' ? detectLanguage(text) : lang;
  return resolved === 'ja'
    ? tokenizeJapanese(text, extraStops)
    : tokenizeEnglish(text, extraStops);
}

// ── Word list scaling ─────────────────────────────────────────────────────────

/** Take top N words from a sorted freq list and map counts to pixel font sizes. */
export function scaleWordList(
  freq: WordFreq,
  maxWords: number,
  minSize: number,
  maxSize: number,
): [string, number][] {
  const top = freq.slice(0, maxWords);
  if (top.length === 0) return [];
  const maxFreq = top[0][1];
  return top.map(([word, count]) => [
    word,
    Math.round(minSize + (count / maxFreq) * (maxSize - minSize)),
  ]);
}

// ── Font family ───────────────────────────────────────────────────────────────

export function fontFamilyFor(lang: Lang): string {
  return lang === 'ja'
    ? '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif'
    : 'system-ui, -apple-system, sans-serif';
}
