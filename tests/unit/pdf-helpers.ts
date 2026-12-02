import { PDFDocument, StandardFonts } from 'pdf-lib';

/** A PDF whose page widths encode their 1-based number (page n is 200+n points wide). */
export async function makePdf(pages: number, widthBase = 200): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    const page = doc.addPage([widthBase + i, 300]);
    page.drawText(`Page ${i}`, { x: 20, y: 150, size: 18, font });
  }
  return doc.save();
}

export async function pageWidths(bytes: Uint8Array): Promise<number[]> {
  return (await PDFDocument.load(bytes)).getPages().map((p) => p.getWidth());
}
