/**
 * webcodecs-mux.ts
 * Encode/decode/mux audio and video using the native browser WebCodecs API.
 * No WASM — container I/O via mediabunny / mp4box (pure JS).
 */

import {
  Output, Mp4OutputFormat, WebMOutputFormat,
  BufferTarget, EncodedVideoPacketSource, EncodedAudioPacketSource, EncodedPacket,
} from 'mediabunny';
import { createFile, DataStream, Endianness } from 'mp4box';

// @ts-ignore — lamejs is a CJS module without types
import lamejs from 'lamejs';
// lamejs was written for a concatenated single-scope bundle; its individual
// source files reference sibling constructors as implicit globals. When Vite
// converts each file to ESM those globals are undefined. Expose them on
// globalThis so any lamejs file can find them at call time.
// @ts-ignore
import _MPEGMode     from 'lamejs/src/js/MPEGMode.js';
// @ts-ignore
import _Lame         from 'lamejs/src/js/Lame.js';
// @ts-ignore
import _BitStream    from 'lamejs/src/js/BitStream.js';
// @ts-ignore
import _Encoder      from 'lamejs/src/js/Encoder.js';
// @ts-ignore
import _GainAnalysis from 'lamejs/src/js/GainAnalysis.js';
// @ts-ignore
import _Quantize     from 'lamejs/src/js/Quantize.js';
// @ts-ignore
import _QuantizePVT  from 'lamejs/src/js/QuantizePVT.js';
// @ts-ignore
import _Takehiro     from 'lamejs/src/js/Takehiro.js';
// @ts-ignore
import _VBRTag       from 'lamejs/src/js/VBRTag.js';
Object.assign(globalThis, {
  MPEGMode: _MPEGMode, Lame: _Lame, BitStream: _BitStream,
  Encoder: _Encoder, GainAnalysis: _GainAnalysis, Quantize: _Quantize,
  QuantizePVT: _QuantizePVT, Takehiro: _Takehiro, VBRTag: _VBRTag,
});

// ── MIME helpers ──────────────────────────────────────────────────────────────

const MIME: Record<string, string> = {
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
  mp3: 'audio/mpeg', wav: 'audio/wav', aac: 'audio/aac',
};
export const mimeFor = (ext: string) => MIME[ext] ?? 'application/octet-stream';

// ── Quality presets (replaces ffmpeg codec args) ──────────────────────────────

const QUALITY_BITRATE = {
  fast:     { h264: 2_000_000, vp9: 1_000_000 },
  balanced: { h264: 4_000_000, vp9: 2_000_000 },
  high:     { h264: 8_000_000, vp9: 4_000_000 },
} as const;

/**
 * Build an H.264 codec string with the minimum AVC level required for the
 * given coded dimensions (High profile, no constraints).
 * avc1.PPCCLL  PP=64 (High), CC=00, LL=level in hex
 */
function h264Codec(width: number, height: number): string {
  const px = Math.ceil(width / 16) * 16 * Math.ceil(height / 16) * 16;
  let level: number;
  if      (px <=   414_720) level = 0x1E; // 3.0 — up to ~720×576
  else if (px <=   921_600) level = 0x1F; // 3.1 — up to 1280×720
  else if (px <= 2_097_152) level = 0x28; // 4.0 — up to 1920×1080
  else if (px <= 2_228_224) level = 0x29; // 4.1
  else if (px <= 5_242_880) level = 0x32; // 5.0 — up to 3840×2160 (4K)
  else                       level = 0x33; // 5.1
  return `avc1.6400${level.toString(16).padStart(2, '0')}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Layer 1 — Audio decode (via AudioContext; handles any browser-supported format)
// ─────────────────────────────────────────────────────────────────────────────

export async function decodeAudioBlob(blob: Blob): Promise<{
  samples: Float32Array[];
  sampleRate: number;
  numberOfChannels: number;
  duration: number;
}> {
  const arrayBuffer = await blob.arrayBuffer();
  const audioCtx = new AudioContext();
  try {
    const decoded = await audioCtx.decodeAudioData(arrayBuffer);
    const samples: Float32Array[] = [];
    for (let c = 0; c < decoded.numberOfChannels; c++) {
      samples.push(new Float32Array(decoded.getChannelData(c)));
    }
    return {
      samples,
      sampleRate: decoded.sampleRate,
      numberOfChannels: decoded.numberOfChannels,
      duration: decoded.duration,
    };
  } finally {
    await audioCtx.close();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Layer 2 — Audio encode
// ─────────────────────────────────────────────────────────────────────────────

/** Write PCM Float32 samples to a standard RIFF WAV (16-bit PCM, interleaved). */
export function encodeWAV(samples: Float32Array[], sampleRate: number): Uint8Array {
  const numChannels = samples.length;
  const numSamples = samples[0]?.length ?? 0;
  const dataLen = numSamples * numChannels * 2;
  const buf = new ArrayBuffer(44 + dataLen);
  const dv  = new DataView(buf);

  const str = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i));
  };
  str(0, 'RIFF'); dv.setUint32(4, 36 + dataLen, true);
  str(8, 'WAVE'); str(12, 'fmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);                          // PCM
  dv.setUint16(22, numChannels, true);
  dv.setUint32(24, sampleRate, true);
  dv.setUint32(28, sampleRate * numChannels * 2, true); // byteRate
  dv.setUint16(32, numChannels * 2, true);              // blockAlign
  dv.setUint16(34, 16, true);                          // bitsPerSample
  str(36, 'data'); dv.setUint32(40, dataLen, true);

  let off = 44;
  for (let i = 0; i < numSamples; i++) {
    for (let c = 0; c < numChannels; c++) {
      const s = Math.max(-1, Math.min(1, samples[c][i]));
      dv.setInt16(off, s < 0 ? s * 32768 : s * 32767, true);
      off += 2;
    }
  }
  return new Uint8Array(buf);
}

/** Encode PCM Float32 to MP3 via lamejs. */
export function encodeMP3(
  samples: Float32Array[],
  sampleRate: number,
  bitrate = 128,
): Uint8Array {
  const channels   = samples.length;
  const numSamples = samples[0]?.length ?? 0;
  const { Mp3Encoder } = lamejs as any;
  const encoder = new Mp3Encoder(channels, sampleRate, bitrate);

  const toInt16 = (ch: Float32Array): Int16Array => {
    const out = new Int16Array(ch.length);
    for (let i = 0; i < ch.length; i++) {
      const s = Math.max(-1, Math.min(1, ch[i]));
      out[i] = s < 0 ? s * 32768 : s * 32767;
    }
    return out;
  };

  const left  = toInt16(samples[0] ?? new Float32Array(0));
  const right = channels > 1 ? toInt16(samples[1]) : left;

  const output: Uint8Array[] = [];
  const block = 1152;
  for (let i = 0; i < numSamples; i += block) {
    const encoded = encoder.encodeBuffer(left.subarray(i, i + block), right.subarray(i, i + block));
    if (encoded.length > 0) output.push(new Uint8Array(encoded.buffer));
  }
  const flushed = encoder.flush();
  if (flushed.length > 0) output.push(new Uint8Array(flushed.buffer));

  const total = output.reduce((a, b) => a + b.length, 0);
  const result = new Uint8Array(total);
  let pos = 0;
  for (const chunk of output) { result.set(chunk, pos); pos += chunk.length; }
  return result;
}

/** Encode PCM Float32 to AAC, wrapped in an M4A container. */
export async function encodeAAC(
  samples: Float32Array[],
  sampleRate: number,
  numberOfChannels: number,
): Promise<Uint8Array> {
  const aacConfig = { codec: 'mp4a.40.2', sampleRate, numberOfChannels, bitrate: 128_000 };
  const support = await AudioEncoder.isConfigSupported(aacConfig).catch(() => ({ supported: false }));
  if (!support.supported) throw new Error('AAC encoding is not supported in this browser/environment');

  const numSamples = samples[0]?.length ?? 0;

  const audioChunks: EncodedAudioChunk[] = [];
  const audioMetas:  EncodedAudioChunkMetadata[] = [];

  const encoder = new AudioEncoder({
    output: (chunk, meta) => {
      audioChunks.push(chunk);
      if (meta) audioMetas.push(meta);
    },
    error: (e) => { throw e; },
  });
  encoder.configure(aacConfig);

  const blockSize = 4096;
  for (let i = 0; i < numSamples; i += blockSize) {
    const frameCount = Math.min(blockSize, numSamples - i);
    const data = new Float32Array(frameCount * numberOfChannels);
    for (let s = 0; s < frameCount; s++) {
      for (let c = 0; c < numberOfChannels; c++) {
        data[s * numberOfChannels + c] = samples[c]?.[i + s] ?? 0;
      }
    }
    const ad = new AudioData({
      format: 'f32',
      sampleRate,
      numberOfFrames: frameCount,
      numberOfChannels,
      timestamp: Math.round(i / sampleRate * 1_000_000),
      data,
    });
    encoder.encode(ad);
    ad.close();
  }
  await encoder.flush();
  encoder.close();

  const target = new BufferTarget();
  const audioSource = new EncodedAudioPacketSource('aac');
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  output.addAudioTrack(audioSource);
  await output.start();
  for (let i = 0; i < audioChunks.length; i++)
    await audioSource.add(EncodedPacket.fromEncodedChunk(audioChunks[i]), audioMetas[i]);
  await output.finalize();
  return new Uint8Array(target.buffer!);
}

// ─────────────────────────────────────────────────────────────────────────────
// Layer 3 — WebM EBML demuxer (video + audio track extraction)
// ─────────────────────────────────────────────────────────────────────────────

export interface WebMTrack {
  trackNumber: number;
  type: 'video' | 'audio';
  codecId: string;
  codecPrivate?: Uint8Array;
  width?: number;
  height?: number;
  sampleRate?: number;
  channels?: number;
}

export interface WebMBlock {
  trackNumber: number;
  timestampMs: number;
  isKeyframe: boolean;
  data: Uint8Array;
}

/** Minimal EBML reader. */
class EbmlReader {
  constructor(private d: Uint8Array, private p = 0) {}

  get offset() { return this.p; }

  readId(): number {
    const b0 = this.d[this.p++];
    if (b0 & 0x80) return b0;
    if (b0 & 0x40) return (b0 << 8) | this.d[this.p++];
    if (b0 & 0x20) { const b1 = this.d[this.p++]; const b2 = this.d[this.p++]; return (b0 << 16) | (b1 << 8) | b2; }
    const b1 = this.d[this.p++]; const b2 = this.d[this.p++]; const b3 = this.d[this.p++];
    return (b0 << 24) | (b1 << 16) | (b2 << 8) | b3;
  }

  readSize(): number {
    const b0 = this.d[this.p++];
    // Determine VINT width from leading bit pattern, clear the marker bit, read remaining bytes
    let width: number, mask: number;
    if      (b0 & 0x80) { width = 1; mask = 0x7F; }
    else if (b0 & 0x40) { width = 2; mask = 0x3F; }
    else if (b0 & 0x20) { width = 3; mask = 0x1F; }
    else if (b0 & 0x10) { width = 4; mask = 0x0F; }
    else if (b0 & 0x08) { width = 5; mask = 0x07; }
    else if (b0 & 0x04) { width = 6; mask = 0x03; }
    else if (b0 & 0x02) { width = 7; mask = 0x01; }
    else                 { width = 8; mask = 0x00; }

    let v = b0 & mask;
    let allFF = v === mask; // track if remaining bytes are all 0xFF (unknown-size marker)
    for (let i = 1; i < width; i++) {
      const b = this.d[this.p++];
      v = v * 256 + b;
      if (b !== 0xFF) allFF = false;
    }
    // Unknown size: all data bits set (EBML "live" size marker → treat as end-of-container)
    return (allFF && width > 1) || (width === 1 && v === 0x7F) ? -1 : v;
  }

  /** Read VINT as used in SimpleBlock track numbers (width bit cleared). */
  readVint(): number { return this.readSize(); }

  readUint(n: number): number { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + this.d[this.p++]; return v; }
  readFloat(n: number): number {
    if (n === 8) { const dv = new DataView(this.d.buffer, this.d.byteOffset + this.p, 8); this.p += 8; return dv.getFloat64(0, false); }
    const dv = new DataView(this.d.buffer, this.d.byteOffset + this.p, 4); this.p += 4; return dv.getFloat32(0, false);
  }
  readString(n: number): string { const s = new TextDecoder().decode(this.d.subarray(this.p, this.p + n)).replace(/\0+$/, ''); this.p += n; return s; }
  readBytes(n: number): Uint8Array { const b = this.d.subarray(this.p, this.p + n); this.p += n; return new Uint8Array(b); }
  skip(n: number) { this.p += n; }
  get length() { return this.d.length; }
}

/** Parse WebM/Matroska data, extracting all tracks and raw frame blocks. */
export function demuxWebM(data: Uint8Array): { tracks: WebMTrack[]; blocks: WebMBlock[]; durationMs: number } {
  const r = new EbmlReader(data);
  const tracks: WebMTrack[] = [];
  const blocks: WebMBlock[] = [];
  let durationMs = 0;

  while (r.offset < r.length - 4) {
    const id   = r.readId();
    const size = r.readSize();
    if (id === 0x1A45DFA3) { // EBML header — skip
      if (size > 0) r.skip(size);
    } else if (id === 0x18538067) { // Segment
      parseSegment(r, size === -1 ? r.length : r.offset + size, tracks, blocks, (d) => { durationMs = d; });
    } else {
      if (size < 0 || size > r.length) break;
      r.skip(size);
    }
  }
  return { tracks, blocks, durationMs };
}

function parseSegment(
  r: EbmlReader, end: number,
  tracks: WebMTrack[], blocks: WebMBlock[],
  onDuration: (ms: number) => void,
) {
  while (r.offset < end - 4) {
    const id   = r.readId();
    const size = r.readSize();
    const next = size === -1 ? end : r.offset + size;
    if (id === 0x1654AE6B) parseTracks(r, next, tracks);       // Tracks
    else if (id === 0x1549A966) parseInfo(r, next, onDuration); // Info
    else if (id === 0x1F43B675) parseCluster(r, next, tracks, blocks); // Cluster
    else if (size >= 0) r.skip(size);
    else break;
    if (r.offset < next) r.skip(next - r.offset);
  }
}

function parseInfo(r: EbmlReader, end: number, onDuration: (ms: number) => void) {
  let timecodeScale = 1_000_000; // default 1ms
  while (r.offset < end - 2) {
    const id   = r.readId();
    const size = r.readSize();
    if (size < 0) break;
    if (id === 0x2AD7B1) timecodeScale = r.readUint(size);         // TimecodeScale
    else if (id === 0x4489) onDuration(r.readFloat(size) * timecodeScale / 1_000_000); // Duration (ns → ms)
    else r.skip(size);
  }
}

function parseTracks(r: EbmlReader, end: number, tracks: WebMTrack[]) {
  while (r.offset < end - 2) {
    const id   = r.readId();
    const size = r.readSize();
    if (size < 0) break;
    const next = r.offset + size;
    if (id === 0xAE) tracks.push(parseTrackEntry(r, next)); // TrackEntry
    else r.skip(size);
    if (r.offset < next) r.skip(next - r.offset);
  }
}

function parseTrackEntry(r: EbmlReader, end: number): WebMTrack {
  const t: Partial<WebMTrack> & { trackNumber: number; type: 'video' | 'audio'; codecId: string } =
    { trackNumber: 0, type: 'video', codecId: '' };
  while (r.offset < end - 2) {
    const id   = r.readId();
    const size = r.readSize();
    if (size < 0) break;
    const next = r.offset + size;
    if      (id === 0xD7)   t.trackNumber = r.readUint(size);
    else if (id === 0x83)   t.type = r.readUint(size) === 2 ? 'audio' : 'video';
    else if (id === 0x86)   t.codecId = r.readString(size);
    else if (id === 0x63A2) t.codecPrivate = r.readBytes(size);
    else if (id === 0xE0) { // Video sub-element
      while (r.offset < next - 2) {
        const vid = r.readId(); const vsz = r.readSize(); if (vsz < 0) break;
        if      (vid === 0xB0) t.width  = r.readUint(vsz);
        else if (vid === 0xBA) t.height = r.readUint(vsz);
        else r.skip(vsz);
      }
    } else if (id === 0xE1) { // Audio sub-element
      while (r.offset < next - 2) {
        const aid = r.readId(); const asz = r.readSize(); if (asz < 0) break;
        if      (aid === 0xB5) t.sampleRate = Math.round(r.readFloat(asz));
        else if (aid === 0x9F) t.channels   = r.readUint(asz);
        else r.skip(asz);
      }
    } else r.skip(size);
    if (r.offset < next) r.skip(next - r.offset);
  }
  return t as WebMTrack;
}

function parseCluster(r: EbmlReader, end: number, tracks: WebMTrack[], blocks: WebMBlock[]) {
  let clusterTs = 0;
  while (r.offset < end - 2) {
    const id   = r.readId();
    const size = r.readSize();
    if (size < 0) break;
    if (id === 0xE7) { // Timecode
      clusterTs = r.readUint(size);
    } else if (id === 0xA3) { // SimpleBlock
      const blockEnd  = r.offset + size;
      const trackNum  = r.readVint();
      const relTs     = new DataView(r['d'].buffer, r['d'].byteOffset + r['offset'], 2).getInt16(0, false);
      r['p'] += 2;
      const flags     = r['d'][r['p']++];
      const isKeyframe = (flags & 0x80) !== 0;
      const frameData = r.readBytes(blockEnd - r.offset);
      blocks.push({ trackNumber: trackNum, timestampMs: clusterTs + relTs, isKeyframe, data: frameData });
    } else {
      r.skip(size);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Layer 4 — MP4 demux (via mp4box)
// ─────────────────────────────────────────────────────────────────────────────

interface Mp4Sample {
  data: Uint8Array;
  timestampUs: number;  // presentation timestamp in microseconds
  durationUs: number;
  isSync: boolean;
}

interface Mp4Demuxed {
  videoTrack?: { codec: string; width: number; height: number; description?: Uint8Array; samples: Mp4Sample[] };
  audioTrack?: { codec: string; sampleRate: number; numberOfChannels: number; samples: Mp4Sample[] };
  durationMs: number;
}

export function demuxMP4(data: Uint8Array): Mp4Demuxed {
  const mp4 = createFile();
  const result: Mp4Demuxed = { durationMs: 0 };
  const sampleMap: Record<number, Mp4Sample[]> = {};

  mp4.onReady = (info: any) => {
    result.durationMs = (info.duration / info.timescale) * 1000;

    for (const track of (info.tracks as any[])) {
      sampleMap[track.id] = [];
      mp4.setExtractionOptions(track.id, null, { nbSamples: 1000 });

      if (track.type === 'video') {
        const desc = getTrackDescription(mp4, track.id);
        result.videoTrack = {
          codec: track.codec,
          width: track.video.width,
          height: track.video.height,
          description: desc,
          samples: sampleMap[track.id],
        };
      } else if (track.type === 'audio') {
        result.audioTrack = {
          codec: track.codec,
          sampleRate: track.audio.sample_rate,
          numberOfChannels: track.audio.channel_count,
          samples: sampleMap[track.id],
        };
      }
    }
    mp4.start();
  };

  mp4.onSamples = (_id: number, _user: any, samples: any[]) => {
    const arr = sampleMap[_id];
    if (!arr) return;
    for (const s of samples) {
      arr.push({
        data: new Uint8Array(s.data),
        timestampUs: Math.round(s.cts / s.timescale * 1_000_000),
        durationUs:  Math.round(s.duration / s.timescale * 1_000_000),
        isSync: !!s.is_sync,
      });
    }
  };

  mp4.onError = (e: any) => { throw new Error(String(e)); };

  const ab = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  (ab as any).fileStart = 0;
  mp4.appendBuffer(ab);
  mp4.flush();

  return result;
}

function getTrackDescription(mp4: any, trackId: number): Uint8Array | undefined {
  try {
    const trak = mp4.getTrackById(trackId);
    const entry = trak?.mdia?.minf?.stbl?.stsd?.entries?.[0];
    const box = entry?.avcC ?? entry?.hvcC ?? entry?.vpcC ?? entry?.av1C;
    if (!box) return undefined;
    const stream = new DataStream(undefined, 0, Endianness.BIG_ENDIAN);
    box.write(stream);
    return new Uint8Array(stream.buffer, 8);
  } catch { return undefined; }
}

// ─────────────────────────────────────────────────────────────────────────────
// Layer 5 — Video transcode via WebCodecs
// ─────────────────────────────────────────────────────────────────────────────

interface EncodedVideoResult {
  chunks: EncodedVideoChunk[];
  metas: (EncodedVideoChunkMetadata | null)[];
}

async function encodeVideoChunks(
  frames: VideoFrame[],
  codec: string,
  width: number, height: number,
  bitrate: number,
  onProgress?: (pct: number) => void,
): Promise<EncodedVideoResult> {
  const chunks: EncodedVideoChunk[] = [];
  const metas:  (EncodedVideoChunkMetadata | null)[] = [];
  const total = frames.length;

  const encoder = new VideoEncoder({
    output: (chunk, meta) => { chunks.push(chunk); metas.push(meta ?? null); },
    error: (e) => { throw e; },
  });

  encoder.configure({
    codec,
    width, height,
    bitrate,
    framerate: 30,
    latencyMode: codec.startsWith('vp09') ? 'realtime' : 'quality',
  });

  for (let i = 0; i < frames.length; i++) {
    const src = frames[i];
    // Convert to a normalized pixel format via OffscreenCanvas.
    // VideoDecoder may output hardware-accelerated frames whose raw format
    // the VideoEncoder won't accept directly ("Unexpected frame format").
    const canvas = new OffscreenCanvas(src.displayWidth, src.displayHeight);
    (canvas.getContext('2d') as OffscreenCanvasRenderingContext2D).drawImage(src, 0, 0);
    const ts  = src.timestamp;
    const dur = src.duration ?? undefined;
    src.close();
    const frame = new VideoFrame(canvas, { timestamp: ts, ...(dur !== undefined && { duration: dur }) });
    encoder.encode(frame, { keyFrame: i % 60 === 0 });
    frame.close();
    if (onProgress && i % 10 === 0) onProgress(Math.round(i / total * 90));
  }
  await encoder.flush();
  encoder.close();
  onProgress?.(100);
  return { chunks, metas };
}

async function decodeVideoChunks(
  rawChunks: { data: Uint8Array; timestampUs: number; isKeyframe: boolean }[],
  config: VideoDecoderConfig,
): Promise<VideoFrame[]> {
  const frames: VideoFrame[] = [];

  const decoder = new VideoDecoder({
    output: (frame) => frames.push(frame),
    error: (e) => { throw e; },
  });
  decoder.configure(config);

  for (const raw of rawChunks) {
    decoder.decode(new EncodedVideoChunk({
      type: raw.isKeyframe ? 'key' : 'delta',
      timestamp: raw.timestampUs,
      data: raw.data,
    }));
  }
  await decoder.flush();
  decoder.close();
  return frames;
}

// ─────────────────────────────────────────────────────────────────────────────
// Layer 6 — Mux helpers
// ─────────────────────────────────────────────────────────────────────────────

async function muxMP4(
  video: { chunks: EncodedVideoChunk[]; metas: (EncodedVideoChunkMetadata | null)[]; width: number; height: number } | null,
  audio: { chunks: EncodedAudioChunk[]; metas: (EncodedAudioChunkMetadata | null)[]; sampleRate: number; numberOfChannels: number } | null,
): Promise<Uint8Array> {
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  let videoSource: EncodedVideoPacketSource | undefined;
  let audioSource: EncodedAudioPacketSource | undefined;
  if (video) { videoSource = new EncodedVideoPacketSource('avc'); output.addVideoTrack(videoSource); }
  if (audio) { audioSource = new EncodedAudioPacketSource('aac'); output.addAudioTrack(audioSource); }
  await output.start();
  if (video) for (let i = 0; i < video.chunks.length; i++)
    await videoSource!.add(EncodedPacket.fromEncodedChunk(video.chunks[i]), video.metas[i] ?? undefined);
  if (audio) for (let i = 0; i < audio.chunks.length; i++)
    await audioSource!.add(EncodedPacket.fromEncodedChunk(audio.chunks[i]), audio.metas[i] ?? undefined);
  await output.finalize();
  return new Uint8Array(target.buffer!);
}

async function muxWebM(
  video: { chunks: EncodedVideoChunk[]; metas: (EncodedVideoChunkMetadata | null)[]; width: number; height: number } | null,
  audio: { chunks: EncodedAudioChunk[]; metas: (EncodedAudioChunkMetadata | null)[]; sampleRate: number; numberOfChannels: number } | null,
): Promise<Uint8Array> {
  const target = new BufferTarget();
  const output = new Output({ format: new WebMOutputFormat(), target });
  let videoSource: EncodedVideoPacketSource | undefined;
  let audioSource: EncodedAudioPacketSource | undefined;
  if (video) { videoSource = new EncodedVideoPacketSource('vp9'); output.addVideoTrack(videoSource); }
  if (audio) { audioSource = new EncodedAudioPacketSource('opus'); output.addAudioTrack(audioSource); }
  await output.start();
  if (video) for (let i = 0; i < video.chunks.length; i++)
    await videoSource!.add(EncodedPacket.fromEncodedChunk(video.chunks[i]), video.metas[i] ?? undefined);
  if (audio) for (let i = 0; i < audio.chunks.length; i++)
    await audioSource!.add(EncodedPacket.fromEncodedChunk(audio.chunks[i]), audio.metas[i] ?? undefined);
  await output.finalize();
  return new Uint8Array(target.buffer!);
}

// Encode Opus audio from PCM for WebM audio mux
async function encodeOpus(
  samples: Float32Array[],
  sampleRate: number,
  numberOfChannels: number,
): Promise<{ chunks: EncodedAudioChunk[]; metas: (EncodedAudioChunkMetadata | null)[] }> {
  const numSamples = samples[0]?.length ?? 0;
  const chunks: EncodedAudioChunk[] = [];
  const metas:  (EncodedAudioChunkMetadata | null)[] = [];

  const encoder = new AudioEncoder({
    output: (chunk, meta) => { chunks.push(chunk); metas.push(meta ?? null); },
    error: (e) => { throw e; },
  });
  encoder.configure({ codec: 'opus', sampleRate, numberOfChannels, bitrate: 128_000 });

  const blockSize = 4096;
  for (let i = 0; i < numSamples; i += blockSize) {
    const frameCount = Math.min(blockSize, numSamples - i);
    const data = new Float32Array(frameCount * numberOfChannels);
    for (let s = 0; s < frameCount; s++) {
      for (let c = 0; c < numberOfChannels; c++) {
        data[s * numberOfChannels + c] = samples[c]?.[i + s] ?? 0;
      }
    }
    const ad = new AudioData({
      format: 'f32', sampleRate, numberOfFrames: frameCount, numberOfChannels,
      timestamp: Math.round(i / sampleRate * 1_000_000), data,
    });
    encoder.encode(ad);
    ad.close();
  }
  await encoder.flush();
  encoder.close();
  return { chunks, metas };
}

// ─────────────────────────────────────────────────────────────────────────────
// High-level API — Drop-in replacements for ffmpeg-based functions
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Transcode a MediaRecorder WebM audio blob to the requested format.
 * Replaces `convertRecording` in audio-record.ts.
 * Supported outFmt: 'webm' (pass-through), 'wav', 'mp3', 'aac'
 */
export async function transcodeAudioRecording(
  blob: Blob,
  outFmt: string,
): Promise<{ blob: Blob; name: string }> {
  const { nowStamp } = await import('./utils');
  const name = `audio-${nowStamp()}.${outFmt}`;

  if (outFmt === 'webm') return { blob, name };

  const { samples, sampleRate, numberOfChannels } = await decodeAudioBlob(blob);

  let data: Uint8Array;
  if (outFmt === 'wav') {
    data = encodeWAV(samples, sampleRate);
  } else if (outFmt === 'mp3') {
    data = encodeMP3(samples, sampleRate);
  } else if (outFmt === 'aac') {
    data = await encodeAAC(samples, sampleRate, numberOfChannels);
  } else {
    throw new Error(`Unsupported audio output format: ${outFmt}`);
  }

  return { blob: new Blob([data], { type: mimeFor(outFmt) }), name };
}

/**
 * Transcode a MediaRecorder WebM video blob to the requested format.
 * Replaces `convertVideoRecording` in video-record.ts.
 * Supported outFmt: 'webm' (pass-through), 'mp4'
 */
export async function transcodeWebMRecording(
  blob: Blob,
  outFmt: string,
  onProgress?: (pct: number) => void,
): Promise<{ blob: Blob; name: string }> {
  const { nowStamp } = await import('./utils');
  const name = `video-${nowStamp()}.${outFmt}`;

  if (outFmt === 'webm') return { blob, name };

  const data  = new Uint8Array(await blob.arrayBuffer());
  const demux = demuxWebM(data);

  const videoTrack = demux.tracks.find(t => t.type === 'video');
  const audioTrack = demux.tracks.find(t => t.type === 'audio');

  // Decode video
  let videoResult: { chunks: EncodedVideoChunk[]; metas: (EncodedVideoChunkMetadata | null)[]; width: number; height: number } | null = null;
  if (videoTrack) {
    const videoBlocks = demux.blocks.filter(b => b.trackNumber === videoTrack.trackNumber);
    const codec = videoTrack.codecId === 'V_VP8' ? 'vp8' : 'vp09.00.10.08';
    const frames = await decodeVideoChunks(
      videoBlocks.map(b => ({ data: b.data, timestampUs: b.timestampMs * 1000, isKeyframe: b.isKeyframe })),
      { codec, codedWidth: videoTrack.width ?? 1280, codedHeight: videoTrack.height ?? 720, description: videoTrack.codecPrivate },
    );
    const w = videoTrack.width ?? (frames[0]?.codedWidth ?? 1280);
    const h = videoTrack.height ?? (frames[0]?.codedHeight ?? 720);
    const encoded = await encodeVideoChunks(frames, h264Codec(w, h), w, h, QUALITY_BITRATE.balanced.h264, onProgress);
    videoResult = { ...encoded, width: w, height: h };
  }

  // Decode audio
  let audioResult: { chunks: EncodedAudioChunk[]; metas: (EncodedAudioChunkMetadata | null)[]; sampleRate: number; numberOfChannels: number } | null = null;
  if (audioTrack) {
    const audioOnlyBlob = new Blob([blob], { type: 'audio/webm' });
    const { samples, sampleRate, numberOfChannels } = await decodeAudioBlob(audioOnlyBlob);
    const aacSupported = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2', sampleRate, numberOfChannels, bitrate: 128_000,
    }).then(r => r.supported).catch(() => false);
    if (aacSupported) {
      const { chunks, metas } = await encodeAacChunks(samples, sampleRate, numberOfChannels);
      audioResult = { chunks, metas, sampleRate, numberOfChannels };
    }
    // If AAC is not available (e.g. headless browser) produce video-only MP4
  }

  const bytes = await muxMP4(videoResult, audioResult);
  return { blob: new Blob([bytes], { type: mimeFor(outFmt) }), name };
}

// Internal: encode PCM → AAC chunks (without wrapping in M4A)
async function encodeAacChunks(
  samples: Float32Array[],
  sampleRate: number,
  numberOfChannels: number,
): Promise<{ chunks: EncodedAudioChunk[]; metas: (EncodedAudioChunkMetadata | null)[] }> {
  const numSamples = samples[0]?.length ?? 0;
  const chunks: EncodedAudioChunk[] = [];
  const metas:  (EncodedAudioChunkMetadata | null)[] = [];

  const aacConfig = { codec: 'mp4a.40.2', sampleRate, numberOfChannels, bitrate: 128_000 };
  const support = await AudioEncoder.isConfigSupported(aacConfig).catch(() => ({ supported: false }));
  if (!support.supported) throw new Error('AAC encoding is not supported in this browser/environment');

  const encoder = new AudioEncoder({
    output: (chunk, meta) => { chunks.push(chunk); metas.push(meta ?? null); },
    error: (e) => { throw e; },
  });
  encoder.configure(aacConfig);

  const blockSize = 4096;
  for (let i = 0; i < numSamples; i += blockSize) {
    const frameCount = Math.min(blockSize, numSamples - i);
    const data = new Float32Array(frameCount * numberOfChannels);
    for (let s = 0; s < frameCount; s++) {
      for (let c = 0; c < numberOfChannels; c++) {
        data[s * numberOfChannels + c] = samples[c]?.[i + s] ?? 0;
      }
    }
    const ad = new AudioData({
      format: 'f32', sampleRate, numberOfFrames: frameCount, numberOfChannels,
      timestamp: Math.round(i / sampleRate * 1_000_000), data,
    });
    encoder.encode(ad);
    ad.close();
  }
  await encoder.flush();
  encoder.close();
  return { chunks, metas };
}

/**
 * Convert an arbitrary video file to the target format and quality.
 * Replaces `convertVideo` in video-edit.ts.
 */
export async function convertVideoFile(
  file: File,
  outFmt: string,
  quality: 'fast' | 'balanced' | 'high',
  onProgress?: (pct: number) => void,
): Promise<Blob> {
  const data = new Uint8Array(await file.arrayBuffer());
  const ext  = file.name.split('.').pop()?.toLowerCase() ?? '';

  const { frames, audioSamples, width, height, sampleRate, numberOfChannels } =
    await decodeVideoFile(data, ext);

  const toMP4 = outFmt === 'mp4' || outFmt === 'mov';
  const bitrate = toMP4 ? QUALITY_BITRATE[quality].h264 : QUALITY_BITRATE[quality].vp9;
  const vCodec  = toMP4 ? h264Codec(width, height) : 'vp09.00.10.08';

  const videoResult = await encodeVideoChunks(frames, vCodec, width, height, bitrate, onProgress);

  let bytes: Uint8Array;
  if (toMP4) {
    const audioResult = audioSamples
      ? { ...(await encodeAacChunks(audioSamples.samples, audioSamples.sampleRate, audioSamples.numberOfChannels)), sampleRate: audioSamples.sampleRate, numberOfChannels: audioSamples.numberOfChannels }
      : null;
    bytes = await muxMP4({ ...videoResult, width, height }, audioResult);
  } else {
    const audioResult = audioSamples
      ? { ...(await encodeOpus(audioSamples.samples, audioSamples.sampleRate, audioSamples.numberOfChannels)), sampleRate: audioSamples.sampleRate, numberOfChannels: audioSamples.numberOfChannels }
      : null;
    bytes = await muxWebM({ ...videoResult, width, height }, audioResult);
  }

  return new Blob([bytes], { type: mimeFor(outFmt) });
}

/**
 * Trim a video file to start/end times (in seconds).
 * Replaces `trimVideo` in video-edit.ts.
 */
export async function trimVideoFile(
  file: File,
  startSec: number,
  endSec: number,
  outFmt: string,
  onProgress?: (pct: number) => void,
): Promise<Blob> {
  const data = new Uint8Array(await file.arrayBuffer());
  const ext  = file.name.split('.').pop()?.toLowerCase() ?? '';

  const { frames, audioSamples, width, height } = await decodeVideoFile(data, ext, startSec, endSec);

  const toMP4 = outFmt === 'mp4' || outFmt === 'mov';
  const vCodec = toMP4 ? h264Codec(width, height) : 'vp09.00.10.08';
  const bitrate = toMP4 ? QUALITY_BITRATE.balanced.h264 : QUALITY_BITRATE.balanced.vp9;

  const videoResult = await encodeVideoChunks(frames, vCodec, width, height, bitrate, onProgress);

  let bytes: Uint8Array;
  if (toMP4) {
    let audioResult: { chunks: EncodedAudioChunk[]; metas: (EncodedAudioChunkMetadata | null)[]; sampleRate: number; numberOfChannels: number } | null = null;
    if (audioSamples) {
      const { sampleRate: sr, numberOfChannels: nc } = audioSamples;
      const aacOk = await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: sr, numberOfChannels: nc, bitrate: 128_000 })
        .then(r => r.supported).catch(() => false);
      if (aacOk) audioResult = { ...(await encodeAacChunks(audioSamples.samples, sr, nc)), sampleRate: sr, numberOfChannels: nc };
    }
    bytes = await muxMP4({ ...videoResult, width, height }, audioResult);
  } else {
    const audioResult = audioSamples
      ? { ...(await encodeOpus(audioSamples.samples, audioSamples.sampleRate, audioSamples.numberOfChannels)), sampleRate: audioSamples.sampleRate, numberOfChannels: audioSamples.numberOfChannels }
      : null;
    bytes = await muxWebM({ ...videoResult, width, height }, audioResult);
  }

  return new Blob([bytes], { type: mimeFor(outFmt) });
}

/**
 * Trim an audio file to start/end times (in seconds).
 * Replaces `trimAudio` in audio-trim.ts.
 */
export async function trimAudioFile(
  file: File,
  startSec: number,
  endSec: number,
  outFmt: string,
): Promise<Blob> {
  const { samples, sampleRate, numberOfChannels } = await decodeAudioBlob(file);

  const startFrame = Math.round(startSec * sampleRate);
  const endFrame   = Math.round(endSec   * sampleRate);
  const trimmed    = samples.map(ch => ch.slice(startFrame, endFrame));

  let data: Uint8Array;
  if (outFmt === 'wav') {
    data = encodeWAV(trimmed, sampleRate);
  } else if (outFmt === 'mp3') {
    data = encodeMP3(trimmed, sampleRate);
  } else if (outFmt === 'aac') {
    data = await encodeAAC(trimmed, sampleRate, numberOfChannels);
  } else if (outFmt === 'webm') {
    const { chunks, metas } = await encodeOpus(trimmed, sampleRate, numberOfChannels);
    const tgt = new BufferTarget();
    const audioSrc = new EncodedAudioPacketSource('opus');
    const opusOut = new Output({ format: new WebMOutputFormat(), target: tgt });
    opusOut.addAudioTrack(audioSrc);
    await opusOut.start();
    for (let i = 0; i < chunks.length; i++)
      await audioSrc.add(EncodedPacket.fromEncodedChunk(chunks[i]), metas[i] ?? undefined);
    await opusOut.finalize();
    data = new Uint8Array(tgt.buffer!);
  } else {
    throw new Error(`Unsupported audio output format: ${outFmt}`);
  }

  return new Blob([data], { type: mimeFor(outFmt) });
}

// ─────────────────────────────────────────────────────────────────────────────
// Internal: decode video file (WebM or MP4/MOV) to VideoFrame[]
// ─────────────────────────────────────────────────────────────────────────────

interface DecodedVideo {
  frames: VideoFrame[];
  width: number;
  height: number;
  audioSamples: { samples: Float32Array[]; sampleRate: number; numberOfChannels: number } | null;
}

async function decodeVideoFile(
  data: Uint8Array,
  ext: string,
  startSec?: number,
  endSec?: number,
): Promise<DecodedVideo> {
  const startUs = startSec != null ? startSec * 1_000_000 : -Infinity;
  const endUs   = endSec   != null ? endSec   * 1_000_000 :  Infinity;

  if (ext === 'webm' || ext === 'mkv') {
    const demux = demuxWebM(data);
    const videoTrack = demux.tracks.find(t => t.type === 'video');
    if (!videoTrack) throw new Error('No video track found in WebM');

    const videoBlocks = demux.blocks
      .filter(b => b.trackNumber === videoTrack.trackNumber &&
                   b.timestampMs * 1000 >= startUs && b.timestampMs * 1000 < endUs);

    const tsOffset = (videoBlocks[0]?.timestampMs ?? 0) * 1000;
    const codec = videoTrack.codecId === 'V_VP8' ? 'vp8' : 'vp09.00.10.08';
    const frames = await decodeVideoChunks(
      videoBlocks.map(b => ({ data: b.data, timestampUs: b.timestampMs * 1000 - tsOffset, isKeyframe: b.isKeyframe })),
      { codec, codedWidth: videoTrack.width ?? 1280, codedHeight: videoTrack.height ?? 720, description: videoTrack.codecPrivate },
    );
    const w = videoTrack.width ?? frames[0]?.codedWidth ?? 1280;
    const h = videoTrack.height ?? frames[0]?.codedHeight ?? 720;

    // Decode audio via AudioContext (simpler for WebM)
    let audioSamples: DecodedVideo['audioSamples'] = null;
    const hasAudio = demux.tracks.some(t => t.type === 'audio');
    if (hasAudio) {
      try {
        const audioBlob = new Blob([data], { type: 'audio/webm' });
        const decoded = await decodeAudioBlob(audioBlob);
        if (startSec != null || endSec != null) {
          const s = Math.round((startSec ?? 0) * decoded.sampleRate);
          const e = endSec != null ? Math.round(endSec * decoded.sampleRate) : undefined;
          audioSamples = { samples: decoded.samples.map(ch => ch.slice(s, e)), sampleRate: decoded.sampleRate, numberOfChannels: decoded.numberOfChannels };
        } else {
          audioSamples = { samples: decoded.samples, sampleRate: decoded.sampleRate, numberOfChannels: decoded.numberOfChannels };
        }
      } catch { /* no audio or decode failed */ }
    }

    return { frames, width: w, height: h, audioSamples };

  } else {
    // MP4 / MOV / other
    const demux = demuxMP4(data);
    if (!demux.videoTrack) throw new Error('No video track found in MP4');

    const videoSamples = demux.videoTrack.samples
      .filter(s => s.timestampUs >= startUs && s.timestampUs < endUs);

    const tsOffset = videoSamples[0]?.timestampUs ?? 0;
    const frames = await decodeVideoChunks(
      videoSamples.map(s => ({ data: s.data, timestampUs: s.timestampUs - tsOffset, isKeyframe: s.isSync })),
      { codec: demux.videoTrack.codec, codedWidth: demux.videoTrack.width, codedHeight: demux.videoTrack.height, description: demux.videoTrack.description },
    );

    let audioSamples: DecodedVideo['audioSamples'] = null;
    if (demux.audioTrack) {
      try {
        const audioBlob = new Blob([data], { type: 'video/mp4' });
        const decoded = await decodeAudioBlob(audioBlob);
        if (startSec != null || endSec != null) {
          const s = Math.round((startSec ?? 0) * decoded.sampleRate);
          const e = endSec != null ? Math.round(endSec * decoded.sampleRate) : undefined;
          audioSamples = { samples: decoded.samples.map(ch => ch.slice(s, e)), sampleRate: decoded.sampleRate, numberOfChannels: decoded.numberOfChannels };
        } else {
          audioSamples = { samples: decoded.samples, sampleRate: decoded.sampleRate, numberOfChannels: decoded.numberOfChannels };
        }
      } catch { /* no audio or decode failed */ }
    }

    return { frames, width: demux.videoTrack.width, height: demux.videoTrack.height, audioSamples };
  }
}
