import { PDFDocument } from 'pdf-lib';

/** Build a new PDF holding only the given pages (0-based), in ascending order. */
export async function extractPages(source: Uint8Array, pageIndices: readonly number[]): Promise<Uint8Array> {
  const src = await PDFDocument.load(source, { ignoreEncryption: true });
  const count = src.getPageCount();
  const indices = [...new Set(pageIndices)].sort((a, b) => a - b);
  if (indices.length === 0) throw new Error('No pages selected');
  for (const i of indices) {
    if (!Number.isInteger(i) || i < 0 || i >= count) throw new RangeError(`Page index ${i} is out of range (0–${count - 1})`);
  }
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, indices);
  for (const p of pages) out.addPage(p);
  return out.save();
}

/** Compact 1-based page label, e.g. [0,1,2,4] → "1-3_5". */
export function pageRangeLabel(pageIndices: readonly number[]): string {
  const sorted = [...new Set(pageIndices)].sort((a, b) => a - b).map((i) => i + 1);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i];
    let end = start;
    while (sorted[i + 1] === end + 1) end = sorted[++i];
    parts.push(start === end ? `${start}` : `${start}-${end}`);
  }
  return parts.join('_');
}

/** "report.pdf" + [0,1,4] → "report_pages_1-2_5.pdf" */
export function outputFilename(original: string, pageIndices: readonly number[]): string {
  const stem = original.replace(/\.pdf$/i, '') || 'document';
  return `${stem}_pages_${pageRangeLabel(pageIndices)}.pdf`;
}
