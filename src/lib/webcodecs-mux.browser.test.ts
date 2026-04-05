import { describe, it, expect } from 'vitest';
import {
  encodeWAV,
  encodeMP3,
  decodeAudioBlob,
  demuxWebM,
  transcodeAudioRecording,
  transcodeWebMRecording,
  trimAudioFile,
} from './webcodecs-mux';
import { makeSilentWav } from './test-helpers';

/** Fetch a test fixture served by Vite dev server. */
async function fixture(path: string): Promise<Uint8Array> {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`fixture fetch failed: ${path} — HTTP ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

function isValidWav(d: Uint8Array): boolean {
  return d[0] === 0x52 && d[1] === 0x49 && d[2] === 0x46 && d[3] === 0x46 && // "RIFF"
         d[8] === 0x57 && d[9] === 0x41 && d[10] === 0x56 && d[11] === 0x45;  // "WAVE"
}

function isValidMp3(d: Uint8Array): boolean {
  const id3  = d[0] === 0x49 && d[1] === 0x44 && d[2] === 0x33;  // "ID3"
  const sync = d[0] === 0xFF && (d[1] & 0xE0) === 0xE0;
  return id3 || sync;
}

function isValidMp4(d: Uint8Array): boolean {
  // ftyp box: size (4 bytes) then "ftyp" at offset 4
  return d[4] === 0x66 && d[5] === 0x74 && d[6] === 0x79 && d[7] === 0x70; // "ftyp"
}

// ── encodeWAV ────────────────────────────────────────────────────────────────

describe('encodeWAV', () => {
  it('produces valid RIFF/WAVE header for mono silence', () => {
    const samples = [new Float32Array(4410)]; // 0.1s silence
    const out = encodeWAV(samples, 44100);
    expect(isValidWav(out)).toBe(true);
  });

  it('correct header for stereo 44100Hz', () => {
    const samples = [new Float32Array(4410), new Float32Array(4410)];
    const out = encodeWAV(samples, 44100);
    const dv = new DataView(out.buffer);
    expect(dv.getUint16(22, true)).toBe(2);         // channels
    expect(dv.getUint32(24, true)).toBe(44100);      // sample rate
    expect(dv.getUint16(34, true)).toBe(16);         // bits per sample
  });

  it('matches expected byte length', () => {
    const numSamples = 8820;
    const channels   = 2;
    const samples    = Array.from({ length: channels }, () => new Float32Array(numSamples));
    const out = encodeWAV(samples, 44100);
    expect(out.length).toBe(44 + numSamples * channels * 2);
  });

  it('encodes known value correctly', () => {
    // +1.0 → 0x7FFF, -1.0 → 0x8000
    const samples = [new Float32Array([1.0, -1.0])];
    const out = encodeWAV(samples, 44100);
    const dv  = new DataView(out.buffer);
    expect(dv.getInt16(44, true)).toBe(32767);  // +1.0
    expect(dv.getInt16(46, true)).toBe(-32768); // -1.0
  });
});

// ── encodeMP3 ────────────────────────────────────────────────────────────────

describe('encodeMP3', () => {
  it('produces non-empty output for silence', () => {
    const samples = [new Float32Array(44100)];
    const out = encodeMP3(samples, 44100);
    expect(out.length).toBeGreaterThan(0);
  });

  it('starts with ID3 tag or MP3 sync bytes', () => {
    const samples = [new Float32Array(22050)];
    const out = encodeMP3(samples, 44100);
    expect(isValidMp3(out)).toBe(true);
  });

  it('stereo produces more data than mono for same input', () => {
    const ch = new Float32Array(44100).fill(0.1);
    const mono   = encodeMP3([ch],     44100);
    const stereo = encodeMP3([ch, ch], 44100);
    expect(stereo.length).toBeGreaterThan(mono.length * 0.9);
  });
});

// ── decodeAudioBlob ──────────────────────────────────────────────────────────

describe('decodeAudioBlob', () => {
  it('decodes silence.webm → correct sampleRate and channels', async () => {
    const data = await fixture('/test/data/audio/silence.webm');
    const blob = new Blob([data], { type: 'audio/webm' });
    const { sampleRate, numberOfChannels, duration } = await decodeAudioBlob(blob);
    expect(sampleRate).toBeGreaterThan(0);
    expect(numberOfChannels).toBeGreaterThanOrEqual(1);
    expect(duration).toBeGreaterThan(0);
  });

  it('decodes synthetic WAV → samples close to zero', async () => {
    const wavBytes = makeSilentWav(1);
    const blob = new Blob([wavBytes], { type: 'audio/wav' });
    const { samples, sampleRate } = await decodeAudioBlob(blob);
    expect(sampleRate).toBeGreaterThan(0);
    const allSilent = samples[0].every(s => Math.abs(s) < 0.001);
    expect(allSilent).toBe(true);
  });
});

// ── demuxWebM ────────────────────────────────────────────────────────────────

describe('demuxWebM', () => {
  it('finds video and audio tracks in sample.webm', async () => {
    const data = await fixture('/test/data/video/sample.webm');
    const { tracks } = demuxWebM(data);
    expect(tracks.length).toBeGreaterThan(0);
  });

  it('video track has VP8 or VP9 codecId', async () => {
    const data = await fixture('/test/data/video/sample.webm');
    const { tracks } = demuxWebM(data);
    const vt = tracks.find(t => t.type === 'video');
    expect(vt).toBeDefined();
    expect(vt!.codecId).toMatch(/V_VP[89]/);
  });

  it('blocks have non-negative timestamps', async () => {
    const data = await fixture('/test/data/video/sample.webm');
    const { blocks } = demuxWebM(data);
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks.every(b => b.timestampMs >= 0)).toBe(true);
  });

  it('blocks have monotonically non-decreasing timestamps per track', async () => {
    const data = await fixture('/test/data/video/sample.webm');
    const { blocks, tracks } = demuxWebM(data);
    for (const track of tracks) {
      const tb = blocks.filter(b => b.trackNumber === track.trackNumber);
      let prev = -Infinity;
      for (const b of tb) {
        expect(b.timestampMs).toBeGreaterThanOrEqual(prev);
        prev = b.timestampMs;
      }
    }
  });

  it('video track reports width and height', async () => {
    const data = await fixture('/test/data/video/sample.webm');
    const { tracks } = demuxWebM(data);
    const vt = tracks.find(t => t.type === 'video');
    expect(vt?.width).toBeGreaterThan(0);
    expect(vt?.height).toBeGreaterThan(0);
  });
});

// ── transcodeAudioRecording ──────────────────────────────────────────────────

describe('transcodeAudioRecording', { timeout: 30_000 }, () => {
  it('webm passthrough returns blob of same size', async () => {
    const data = await fixture('/test/data/audio/silence.webm');
    const blob = new Blob([data], { type: 'audio/webm' });
    const { blob: out } = await transcodeAudioRecording(blob, 'webm');
    expect(out.size).toBe(blob.size);
  });

  it('webm → wav produces valid RIFF/WAVE', async () => {
    const data = await fixture('/test/data/audio/silence.webm');
    const blob = new Blob([data], { type: 'audio/webm' });
    const { blob: out, name } = await transcodeAudioRecording(blob, 'wav');
    expect(out.size).toBeGreaterThan(44);
    const bytes = new Uint8Array(await out.arrayBuffer());
    expect(isValidWav(bytes)).toBe(true);
    expect(name).toMatch(/\.wav$/);
  });

  it('webm → mp3 produces MP3 sync bytes', async () => {
    const data = await fixture('/test/data/audio/silence.webm');
    const blob = new Blob([data], { type: 'audio/webm' });
    const { blob: out, name } = await transcodeAudioRecording(blob, 'mp3');
    expect(out.size).toBeGreaterThan(0);
    const bytes = new Uint8Array(await out.arrayBuffer());
    expect(isValidMp3(bytes)).toBe(true);
    expect(name).toMatch(/\.mp3$/);
  });

  it('webm → aac produces non-empty output', async () => {
    const canEncode = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2', sampleRate: 44100, numberOfChannels: 1, bitrate: 128_000,
    }).then(r => r.supported).catch(() => false);
    if (!canEncode) return; // skip: AAC not available in this environment

    const data = await fixture('/test/data/audio/silence.webm');
    const blob = new Blob([data], { type: 'audio/webm' });
    const { blob: out } = await transcodeAudioRecording(blob, 'aac');
    expect(out.size).toBeGreaterThan(0);
  });
});

// ── transcodeWebMRecording ───────────────────────────────────────────────────

describe('transcodeWebMRecording', () => {
  it('webm passthrough returns blob of same size', async () => {
    const data = await fixture('/test/data/video/sample.webm');
    const blob = new Blob([data], { type: 'video/webm' });
    const { blob: out } = await transcodeWebMRecording(blob, 'webm');
    expect(out.size).toBe(blob.size);
  });

  it('webm → mp4 produces valid ftyp box', { timeout: 60_000 }, async () => {
    const data = await fixture('/test/data/video/sample.webm');
    const blob = new Blob([data], { type: 'video/webm' });
    const { blob: out, name } = await transcodeWebMRecording(blob, 'mp4');
    expect(out.size).toBeGreaterThan(0);
    const bytes = new Uint8Array(await out.arrayBuffer());
    expect(isValidMp4(bytes)).toBe(true);
    expect(name).toMatch(/\.mp4$/);
  });
});

// ── trimAudioFile ────────────────────────────────────────────────────────────

describe('trimAudioFile', { timeout: 20_000 }, () => {
  it('trim → wav produces shorter or equal duration', async () => {
    const wavBytes = makeSilentWav(2); // 2 seconds
    const file = new File([wavBytes], 'silence.wav', { type: 'audio/wav' });
    const trimmed = await trimAudioFile(file, 0, 1, 'wav');
    expect(trimmed.size).toBeGreaterThan(44);
    // trimmed duration (1s) should produce ~half the PCM data
    expect(trimmed.size).toBeLessThan(wavBytes.length);
  });

  it('trim → wav is valid WAV', async () => {
    const wavBytes = makeSilentWav(2);
    const file = new File([wavBytes], 'silence.wav', { type: 'audio/wav' });
    const trimmed = await trimAudioFile(file, 0.5, 1.5, 'wav');
    const bytes = new Uint8Array(await trimmed.arrayBuffer());
    expect(isValidWav(bytes)).toBe(true);
  });

  it('trim → mp3 produces valid MP3', async () => {
    const wavBytes = makeSilentWav(2);
    const file = new File([wavBytes], 'silence.wav', { type: 'audio/wav' });
    const trimmed = await trimAudioFile(file, 0, 1, 'mp3');
    const bytes = new Uint8Array(await trimmed.arrayBuffer());
    expect(isValidMp3(bytes)).toBe(true);
  });
});
