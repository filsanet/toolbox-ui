import { crc32 as nodeCrc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { crc32, createZip } from '../../src/lib/zip';

/** Read entry names and contents back from a stored (uncompressed) zip. */
function readZip(zip: Uint8Array) {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const endAt = zip.length - 22;
  expect(view.getUint32(endAt, true)).toBe(0x06054b50);
  const count = view.getUint16(endAt + 10, true);
  let pos = view.getUint32(endAt + 16, true);
  const entries: { name: string; data: Uint8Array; crc: number }[] = [];
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(pos, true)).toBe(0x02014b50);
    const crc = view.getUint32(pos + 16, true);
    const size = view.getUint32(pos + 20, true);
    const nameLen = view.getUint16(pos + 28, true);
    const localAt = view.getUint32(pos + 42, true);
    const name = new TextDecoder().decode(zip.subarray(pos + 46, pos + 46 + nameLen));
    expect(view.getUint32(localAt, true)).toBe(0x04034b50);
    const localNameLen = view.getUint16(localAt + 26, true);
    const dataAt = localAt + 30 + localNameLen;
    entries.push({ name, crc, data: zip.subarray(dataAt, dataAt + size) });
    pos += 46 + nameLen;
  }
  return entries;
}

describe('crc32', () => {
  it('matches zlib', () => {
    const data = new TextEncoder().encode('The quick brown fox jumps over the lazy dog');
    expect(crc32(data)).toBe(nodeCrc32(data));
    expect(crc32(data)).toBe(0x414fa339);
  });
});

describe('createZip', () => {
  it('round-trips entries, including Japanese names', () => {
    const files = [
      { name: 'a.pdf', data: new Uint8Array([1, 2, 3]) },
      { name: '報告書_part2.pdf', data: new Uint8Array(1000).fill(9) },
    ];
    const entries = readZip(createZip(files, new Date(2026, 11, 2, 10, 30)));
    expect(entries.map((e) => e.name)).toEqual(['a.pdf', '報告書_part2.pdf']);
    expect(entries.map((e) => [...e.data])).toEqual(files.map((f) => [...f.data]));
    expect(entries.map((e) => e.crc)).toEqual(files.map((f) => crc32(f.data)));
  });
});
