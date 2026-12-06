import { PDFDocument } from 'pdf-lib';
import { pageRangeLabel } from './save-pages';

/** A run of pages, 0-based and inclusive. */
export interface PageRange {
  start: number;
  end: number;
}

/**
 * Turn "a new file starts at page i" markers into consecutive ranges.
 * Page 0 always starts the first file; markers outside the document are ignored.
 */
export function rangesFromStarts(total: number, starts: Iterable<number>): PageRange[] {
  if (total <= 0) return [];
  const cuts = [...new Set([0, ...starts])].filter((i) => Number.isInteger(i) && i >= 0 && i < total).sort((a, b) => a - b);
  return cuts.map((start, k) => ({ start, end: (cuts[k + 1] ?? total) - 1 }));
}

/** Start markers that split the document every `n` pages. */
export function startsEvery(total: number, n: number): number[] {
  const step = Math.max(1, Math.floor(n));
  const starts: number[] = [];
  for (let i = step; i < total; i += step) starts.push(i);
  return starts;
}

/** Build one PDF per range. */
export async function splitPdf(source: Uint8Array, ranges: readonly PageRange[]): Promise<Uint8Array[]> {
  const src = await PDFDocument.load(source, { ignoreEncryption: true });
  const count = src.getPageCount();
  const outputs: Uint8Array[] = [];
  for (const { start, end } of ranges) {
    if (start < 0 || end >= count || start > end) throw new RangeError(`Bad range ${start}–${end} for ${count} pages`);
    const out = await PDFDocument.create();
    const indices = Array.from({ length: end - start + 1 }, (_, i) => start + i);
    for (const page of await out.copyPages(src, indices)) out.addPage(page);
    outputs.push(await out.save());
  }
  return outputs;
}

/** "report" + part 2 of pages 4–7 → "report_part2_pages_4-7.pdf" */
export function splitFilename(stem: string, part: number, range: PageRange): string {
  const pages = Array.from({ length: range.end - range.start + 1 }, (_, i) => range.start + i);
  return `${stem}_part${part}_pages_${pageRangeLabel(pages)}.pdf`;
}
