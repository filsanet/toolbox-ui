import { describe, it, expect, beforeAll } from 'vitest';
import { getFFmpeg, mimeFor } from './ffmpeg';
import type { FFmpeg } from '@ffmpeg/ffmpeg';

async function fixture(path: string): Promise<Uint8Array> {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`fixture fetch failed: ${path} — HTTP ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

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

describe('ffmpeg.wasm video convert integration', () => {
  let ff: FFmpeg;

  beforeAll(async () => {
    ff = await getFFmpeg();
  }, 120_000);

  it('converts WebM video → MOV (libx264)', async () => {
    const webm = await fixture('/test/data/video/sample.webm');
    expect(webm.byteLength).toBeGreaterThan(100);

    const out = await convert(ff,
      'input.webm', webm,
      'output.mov', ['-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac'],
    );
    expect(out.byteLength).toBeGreaterThan(500);
    expect(String.fromCharCode(...Array.from(out.slice(4, 8)))).toBe('ftyp');
  });

  // VP9 re-encoding is too memory-intensive for WASM in a browser test context and
  // consistently crashes Chromium. Test stream-copy remux to WebM instead, which
  // verifies the container format is handled correctly.
  it('remuxes WebM → WebM (stream copy, exercises WebM output path)', async () => {
    const webm = await fixture('/test/data/video/sample.webm');
    expect(webm.byteLength).toBeGreaterThan(100);

    const out = await convert(ff,
      'input.webm', webm,
      'output.webm', ['-c', 'copy'],
    );
    expect(out.byteLength).toBeGreaterThan(100);
    // WebM starts with EBML header: 0x1A 0x45 0xDF 0xA3
    expect(out[0]).toBe(0x1A);
    expect(out[1]).toBe(0x45);
  });

  it('converts MP4 → MOV (libx264)', async () => {
    const mp4 = await fixture('/test/data/video/sample.mp4');
    expect(mp4.byteLength).toBeGreaterThan(100);

    const out = await convert(ff,
      'input.mp4', mp4,
      'output.mov', ['-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac'],
    );
    expect(out.byteLength).toBeGreaterThan(500);
    expect(String.fromCharCode(...Array.from(out.slice(4, 8)))).toBe('ftyp');
  });
});
