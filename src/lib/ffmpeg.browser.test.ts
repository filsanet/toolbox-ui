import { describe, it, expect, beforeAll } from 'vitest';
import { getFFmpeg, mimeFor } from './ffmpeg';
import type { FFmpeg } from '@ffmpeg/ffmpeg';

// ── helpers ─────────────────────────────────────────────────────────────────

/** Build a minimal valid WAV in memory (44-byte PCM header + silence). */
function makeSilentWav(seconds = 1): Uint8Array {
  const rate = 44100, ch = 1, bits = 16;
  const samples = Math.floor(rate * seconds);
  const dataSize = samples * ch * (bits / 8);
  const buf = new ArrayBuffer(44 + dataSize);
  const v = new DataView(buf);
  const s = (off: number, str: string) =>
    [...str].forEach((c, i) => v.setUint8(off + i, c.charCodeAt(0)));
  s(0, 'RIFF'); v.setUint32(4, 36 + dataSize, true);
  s(8, 'WAVE'); s(12, 'fmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);  v.setUint16(22, ch, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * ch * (bits / 8), true);
  v.setUint16(32, ch * (bits / 8), true); v.setUint16(34, bits, true);
  s(36, 'data'); v.setUint32(40, dataSize, true);
  return new Uint8Array(buf); // PCM data is zeroed = silence
}

/** Fetch a test fixture from the Vite dev server. */
async function fixture(path: string): Promise<Uint8Array> {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`fixture fetch failed: ${path} — HTTP ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

/** Write input, exec args, read output, clean up. Returns output bytes. */
async function convert(
  ff: FFmpeg,
  inName: string, inData: Uint8Array,
  outName: string, args: string[],
): Promise<Uint8Array> {
  await ff.writeFile(inName, inData);
  await ff.exec(['-i', inName, ...args, outName]);
  const out = await ff.readFile(outName) as Uint8Array;
  await ff.deleteFile(inName);
  await ff.deleteFile(outName);
  return out;
}

/** True if bytes have a valid MP3 magic (ID3 tag or sync word). */
function isValidMp3(d: Uint8Array): boolean {
  const id3  = d[0] === 0x49 && d[1] === 0x44 && d[2] === 0x33;
  const sync = d[0] === 0xFF && (d[1] & 0xE0) === 0xE0;
  return id3 || sync;
}

// ── suite ────────────────────────────────────────────────────────────────────

describe('ffmpeg.wasm browser integration', () => {
  let ff: FFmpeg;

  // Load the WASM once for the whole suite (~28 MB download on first run).
  beforeAll(async () => {
    ff = await getFFmpeg();
  }, 120_000);

  it('loads WASM without error', () => {
    expect(ff).toBeDefined();
    expect(ff.loaded).toBe(true);
  });

  it('converts WAV → MP3 (libmp3lame)', async () => {
    const out = await convert(ff,
      'input.wav', makeSilentWav(0.5),
      'output.mp3', ['-c:a', 'libmp3lame', '-q:a', '2'],
    );
    expect(out.byteLength).toBeGreaterThan(100);
    expect(isValidMp3(out)).toBe(true);
  });

  // Key regression test: MediaRecorder outputs WebM/Opus; this must convert to MP3.
  it('converts WebM/Opus → MP3 (MediaRecorder output format)', async () => {
    const webm = await fixture('/test/data/audio/silence.webm');
    expect(webm.byteLength).toBeGreaterThan(50); // sanity-check fixture loaded

    const out = await convert(ff,
      'input.webm', webm,
      'output.mp3', ['-c:a', 'libmp3lame', '-q:a', '2'],
    );
    expect(out.byteLength).toBeGreaterThan(100);
    expect(isValidMp3(out)).toBe(true);
  });

  it('trims a WAV file to a shorter duration', async () => {
    const wav = makeSilentWav(1.0);
    const originalSize = wav.byteLength; // capture before writeFile transfers the buffer
    const out = await convert(ff,
      'input.wav', wav,
      'output.wav', ['-ss', '0', '-t', '0.4', '-c', 'copy'],
    );
    expect(out.byteLength).toBeGreaterThan(44); // at least a valid WAV header
    expect(out.byteLength).toBeLessThan(originalSize);
  });

  // Uses ffmpeg's lavfi built-in sources — no fixture file needed.
  it('encodes synthetic video to MP4 with libx264', async () => {
    await ff.exec([
      '-f', 'lavfi', '-i', 'testsrc=duration=0.5:size=64x64:rate=10',
      '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
      '-t', '0.5',
      '-c:v', 'libx264', '-preset', 'ultrafast',
      '-c:a', 'aac',
      'out.mp4',
    ]);
    const out = await ff.readFile('out.mp4') as Uint8Array;
    await ff.deleteFile('out.mp4');
    expect(out.byteLength).toBeGreaterThan(500);
    // bytes 4-7 of a valid MP4 are 'ftyp'
    expect(String.fromCharCode(...Array.from(out.slice(4, 8)))).toBe('ftyp');
  });

  // ── Video conversion tests ─────────────────────────────────────────────────

  // Key regression test: video/record captures as WebM; this must produce MP4.
  it('converts WebM video → MP4 (libx264) — mirrors video/record post-processing', async () => {
    const webm = await fixture('/test/data/video/sample.webm');
    expect(webm.byteLength).toBeGreaterThan(100);

    const out = await convert(ff,
      'input.webm', webm,
      'output.mp4', ['-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac'],
    );
    expect(out.byteLength).toBeGreaterThan(500);
    expect(String.fromCharCode(...Array.from(out.slice(4, 8)))).toBe('ftyp');
  });

  it('trims WebM video (stream copy, same container)', async () => {
    const webm = await fixture('/test/data/video/sample.webm');
    const originalSize = webm.byteLength;

    const out = await convert(ff,
      'input.webm', webm,
      'output.webm', ['-ss', '0', '-t', '1', '-c', 'copy'],
    );
    expect(out.byteLength).toBeGreaterThan(0);
    expect(out.byteLength).toBeLessThan(originalSize);
  });

  it('trims WebM video and re-encodes to MP4 — mirrors video/edit trim workflow', async () => {
    const webm = await fixture('/test/data/video/sample.webm');

    const out = await convert(ff,
      'input.webm', webm,
      'output.mp4', ['-ss', '0', '-t', '1', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac'],
    );
    expect(out.byteLength).toBeGreaterThan(500);
    expect(String.fromCharCode(...Array.from(out.slice(4, 8)))).toBe('ftyp');
  });

  it('mimeFor returns correct MIME types', () => {
    expect(mimeFor('mp3')).toBe('audio/mpeg');
    expect(mimeFor('mp4')).toBe('video/mp4');
    expect(mimeFor('wav')).toBe('audio/wav');
    expect(mimeFor('webm')).toBe('video/webm');
    expect(mimeFor('xyz')).toBe('application/octet-stream');
  });
});
