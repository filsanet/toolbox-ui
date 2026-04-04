/** Build a minimal valid WAV in memory (44-byte PCM header + silence). */
export function makeSilentWav(seconds = 1): Uint8Array {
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
