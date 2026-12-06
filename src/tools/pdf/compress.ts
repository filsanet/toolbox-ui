import { PDFDocument } from 'pdf-lib';

export type CompressLevel = 'optimize' | 'balanced' | 'smallest';

/** Rendering settings for the image-based levels. */
export const RASTER_SETTINGS: Record<Exclude<CompressLevel, 'optimize'>, { dpi: number; quality: number }> = {
  balanced: { dpi: 150, quality: 0.72 },
  smallest: { dpi: 96, quality: 0.5 },
};

/** Re-save with object streams and without unused objects. Keeps text and vectors. */
export async function optimizePdf(source: Uint8Array): Promise<Uint8Array> {
  const src = await PDFDocument.load(source, { ignoreEncryption: true, updateMetadata: false });
  const out = await PDFDocument.create({ updateMetadata: false });
  for (const page of await out.copyPages(src, src.getPageIndices())) out.addPage(page);
  const title = src.getTitle();
  if (title) out.setTitle(title);
  return out.save({ useObjectStreams: true });
}

export interface RasterPage {
  /** JPEG bytes of the rendered page. */
  jpeg: Uint8Array;
  /** Original page size in PDF points, so the output keeps the same dimensions. */
  width: number;
  height: number;
}

/** Build a PDF where each page is one full-page JPEG. */
export async function pdfFromImages(pages: readonly RasterPage[]): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  for (const p of pages) {
    const img = await out.embedJpg(p.jpeg);
    const page = out.addPage([p.width, p.height]);
    page.drawImage(img, { x: 0, y: 0, width: p.width, height: p.height });
  }
  return out.save({ useObjectStreams: true });
}

/** Percentage saved, rounded; negative when the result grew. */
export function savingsPercent(before: number, after: number): number {
  if (before <= 0) return 0;
  return Math.round((1 - after / before) * 100);
}

export function compressedFilename(stem: string): string {
  return `${stem}_compressed.pdf`;
}
