import { readFile } from 'node:fs/promises';
import type { Download } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';

/** A PDF whose page widths encode their 1-based number (page n is base+n points wide). */
export async function makePdf(pages: number, base = 300): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    const page = doc.addPage([base + i, 400]);
    page.drawText(`Page ${i}`, { x: 40, y: 200, size: 36, font });
  }
  return Buffer.from(await doc.save());
}

export const pdfFile = async (name: string, pages: number, base = 300) => ({
  name,
  mimeType: 'application/pdf',
  buffer: await makePdf(pages, base),
});

export async function downloadedBytes(download: Download): Promise<Buffer> {
  return readFile((await download.path())!);
}

export async function pageWidths(bytes: Uint8Array): Promise<number[]> {
  return (await PDFDocument.load(bytes)).getPages().map((p) => Math.round(p.getWidth()));
}

/** Entry names and bytes of a stored zip (as written by src/lib/zip.ts). */
export function readStoredZip(zip: Buffer): { name: string; data: Buffer }[] {
  const endAt = zip.length - 22;
  const count = zip.readUInt16LE(endAt + 10);
  let pos = zip.readUInt32LE(endAt + 16);
  const out: { name: string; data: Buffer }[] = [];
  for (let i = 0; i < count; i++) {
    const size = zip.readUInt32LE(pos + 20);
    const nameLen = zip.readUInt16LE(pos + 28);
    const localAt = zip.readUInt32LE(pos + 42);
    const name = zip.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    const dataAt = localAt + 30 + zip.readUInt16LE(localAt + 26);
    out.push({ name, data: zip.subarray(dataAt, dataAt + size) });
    pos += 46 + nameLen;
  }
  return out;
}
