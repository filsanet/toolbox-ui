import { PDFDocument } from 'pdf-lib';

/** Join PDFs in the given order into one document. */
export async function mergePdfs(sources: readonly Uint8Array[]): Promise<Uint8Array> {
  if (sources.length === 0) throw new Error('No files to merge');
  const out = await PDFDocument.create();
  for (const bytes of sources) {
    const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
    for (const page of await out.copyPages(src, src.getPageIndices())) out.addPage(page);
  }
  return out.save();
}

/** Move the item at `from` by `delta` places, clamped to the list. Returns a new array. */
export function moveItem<T>(items: readonly T[], from: number, delta: number): T[] {
  const to = Math.min(items.length - 1, Math.max(0, from + delta));
  const copy = [...items];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}
