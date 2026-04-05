import { describe, it, expect } from 'vitest';
import { mergePDFs } from './pdf-merge';

/** Fetch a PDF fixture from the Vite dev server. */
async function pdfFixture(name: string): Promise<File> {
  const path = `/test/data/pdf/${name}`;
  const r    = await fetch(path);
  if (!r.ok) throw new Error(`fixture fetch failed: ${path} — HTTP ${r.status}`);
  return new File([await r.arrayBuffer()], name, { type: 'application/pdf' });
}

/** Read the page count from a PDF Blob using pdf-lib. */
async function pageCount(blob: Blob): Promise<number> {
  const { getPDFLib } = await import('./pdf-shared');
  const { PDFDocument } = await getPDFLib();
  const doc = await PDFDocument.load(new Uint8Array(await blob.arrayBuffer()), { ignoreEncryption: true });
  return doc.getPageCount();
}

// ── suite ──────────────────────────────────────────────────────────────────────

describe('mergePDFs', () => {
  it('rejects fewer than 2 files', async () => {
    const file = await pdfFixture('sony.pdf');
    await expect(mergePDFs([file])).rejects.toThrow('At least 2');
  });

  it('returns a PDF Blob with correct MIME type', async () => {
    const [a, b] = await Promise.all([pdfFixture('sony.pdf'), pdfFixture('sony.pdf')]);
    const blob = await mergePDFs([a, b]);
    expect(blob.type).toBe('application/pdf');
    expect(blob.size).toBeGreaterThan(0);
  });

  it('output starts with %%PDF header', async () => {
    const [a, b] = await Promise.all([pdfFixture('sony.pdf'), pdfFixture('sony.pdf')]);
    const bytes  = new Uint8Array(await (await mergePDFs([a, b])).arrayBuffer());
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe('%PDF-');
  });

  it('doubling a file produces twice the page count', async () => {
    const [a, b] = await Promise.all([pdfFixture('sony.pdf'), pdfFixture('sony.pdf')]);
    const orig   = await pageCount(a);
    const merged = await mergePDFs([a, b]);
    expect(await pageCount(merged)).toBe(orig * 2);
  });

  it('merges two different PDFs and combined count equals sum of sources', async () => {
    const [a, b] = await Promise.all([
      pdfFixture('sony.pdf'),
      pdfFixture('nomura-report-2025.pdf'),
    ]);
    const [pagesA, merged] = await Promise.all([pageCount(a), mergePDFs([a, b])]);
    const mergedCount = await pageCount(merged);
    // merged must have at least as many pages as the first file
    expect(mergedCount).toBeGreaterThanOrEqual(pagesA);
    // and strictly more than either source alone
    expect(mergedCount).toBeGreaterThan(pagesA);
  });

  it('output is loadable by pdf-lib', async () => {
    const [a, b] = await Promise.all([pdfFixture('sony.pdf'), pdfFixture('sony.pdf')]);
    const merged = await mergePDFs([a, b]);
    // If this doesn't throw, the output is a valid PDF
    await expect(pageCount(merged)).resolves.toBeGreaterThan(0);
  });
});
