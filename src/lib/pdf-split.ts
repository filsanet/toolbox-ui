import { getPDFLib } from './pdf-shared';

export interface SplitResult {
  name: string;
  blob: Blob;
}

/**
 * Parse a groups string like "1-3, 4-6, 7" into groups of page numbers (1-based).
 * Each comma-separated token is either a range "a-b" or a single page "n".
 * Returns { pages, label } where label is used as the filename suffix.
 */
export function parsePageGroups(input: string): { pages: number[]; label: string }[] {
  return input
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
    .map(token => {
      const range = token.match(/^(\d+)\s*-\s*(\d+)$/);
      if (range) {
        const a = parseInt(range[1], 10);
        const b = parseInt(range[2], 10);
        const lo = Math.min(a, b), hi = Math.max(a, b);
        const pages = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
        return { pages, label: `${a}-${b}` };
      }
      const n = parseInt(token, 10);
      return isNaN(n) ? null : { pages: [n], label: `${n}` };
    })
    .filter((g): g is NonNullable<typeof g> => g !== null && g.pages.length > 0);
}

/**
 * Split a PDF file into multiple PDFs.
 *
 * mode 'each'   — one file per selected page   → {base}-page-{n}.pdf
 * mode 'chunk'  — N selected pages per file    → {base}-chunk-{n}.pdf
 * mode 'groups' — pages defined by groups spec → {base}-pages{label}.pdf
 */
export async function splitPDF(
  file: File,
  selectedPages: number[],
  mode: 'each' | 'chunk' | 'groups',
  options: { chunkSize?: number; groups?: string } = {},
): Promise<SplitResult[]> {
  const { PDFDocument } = await getPDFLib();
  const srcBytes  = new Uint8Array(await file.arrayBuffer());
  const srcDoc    = await PDFDocument.load(srcBytes, { ignoreEncryption: true });
  const totalPages = srcDoc.getPageCount();
  const base      = file.name.replace(/\.pdf$/i, '');

  async function extract(pageNums: number[], outName: string): Promise<SplitResult> {
    const outDoc  = await PDFDocument.create();
    const indices = pageNums
      .map(p => p - 1)
      .filter(i => i >= 0 && i < totalPages);
    const pages = await outDoc.copyPages(srcDoc, indices);
    pages.forEach((p: any) => outDoc.addPage(p));
    const bytes = await outDoc.save();
    return { name: outName, blob: new Blob([bytes], { type: 'application/pdf' }) };
  }

  const sorted = [...selectedPages].sort((a, b) => a - b);
  const results: SplitResult[] = [];

  if (mode === 'each') {
    for (const p of sorted) {
      results.push(await extract([p], `${base}-page-${p}.pdf`));
    }
  } else if (mode === 'chunk') {
    const size = Math.max(1, options.chunkSize ?? 1);
    for (let i = 0, n = 1; i < sorted.length; i += size, n++) {
      results.push(await extract(sorted.slice(i, i + size), `${base}-chunk-${n}.pdf`));
    }
  } else if (mode === 'groups') {
    const parsed = parsePageGroups(options.groups ?? '');
    if (parsed.length === 0) throw new Error('No valid page groups specified.');
    for (const { pages, label } of parsed) {
      results.push(await extract(pages, `${base}-pages${label}.pdf`));
    }
  }

  return results;
}
