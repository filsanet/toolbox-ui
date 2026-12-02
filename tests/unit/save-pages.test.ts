import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { extractPages, outputFilename, pageRangeLabel } from '../../src/tools/pdf/save-pages';

async function makePdf(pages: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    const page = doc.addPage([200 + i, 300]); // width encodes the page number
    page.drawText(`Page ${i}`, { x: 20, y: 150, size: 18, font });
  }
  return doc.save();
}

describe('extractPages', () => {
  it('keeps only the selected pages, in document order', async () => {
    const out = await PDFDocument.load(await extractPages(await makePdf(5), [3, 0, 3]));
    expect(out.getPageCount()).toBe(2);
    expect(out.getPages().map((p) => p.getWidth())).toEqual([201, 204]);
  });
  it('rejects an empty selection', async () => {
    await expect(extractPages(await makePdf(2), [])).rejects.toThrow(/No pages/);
  });
  it('rejects out-of-range pages', async () => {
    await expect(extractPages(await makePdf(2), [2])).rejects.toThrow(RangeError);
  });
});

describe('file naming', () => {
  it('collapses runs of pages', () => {
    expect(pageRangeLabel([0, 1, 2, 4, 6, 7])).toBe('1-3_5_7-8');
  });
  it('names the output after the source', () => {
    expect(outputFilename('Q3 Report.PDF', [1, 0, 4])).toBe('Q3 Report_pages_1-2_5.pdf');
    expect(outputFilename('.pdf', [0])).toBe('document_pages_1.pdf');
  });
});
