import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { compressedFilename, optimizePdf, savingsPercent } from '../../src/tools/pdf/compress';
import { makePdf, pageWidths } from './pdf-helpers';

describe('optimizePdf', () => {
  it('keeps every page and their sizes', async () => {
    const out = await optimizePdf(await makePdf(4));
    expect(await pageWidths(out)).toEqual([201, 202, 203, 204]);
  });
  it('drops objects no page uses', async () => {
    const doc = await PDFDocument.load(await makePdf(2));
    // Simulate leftovers from editing: a large stream nothing references.
    doc.context.register(doc.context.flateStream(new Uint8Array(200_000).fill(7)));
    doc.context.register(doc.context.stream(new Uint8Array(100_000).map((_, i) => (i * 7919) % 251)));
    const bloated = await doc.save();
    const out = await optimizePdf(bloated);
    expect(out.length).toBeLessThan(bloated.length / 4);
  });
});

describe('savingsPercent', () => {
  it('rounds the saving and goes negative when the file grows', () => {
    expect(savingsPercent(1000, 250)).toBe(75);
    expect(savingsPercent(1000, 1100)).toBe(-10);
    expect(savingsPercent(0, 10)).toBe(0);
  });
});

it('names the output', () => {
  expect(compressedFilename('scan')).toBe('scan_compressed.pdf');
});
