import { getPDFLib, getPDFJS } from './pdf-shared';

/**
 * Merge two or more PDF files into a single PDF Blob.
 * Pages are concatenated in the order of the input array.
 * Falls back to canvas rendering per-file if vector copy fails (e.g. encrypted PDFs).
 */
export async function mergePDFs(files: File[]): Promise<Blob> {
  if (files.length < 2) throw new Error('At least 2 PDFs are required to merge.');

  const { PDFDocument } = await getPDFLib();
  const outDoc = await PDFDocument.create();

  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());

    let vectorOk = false;
    try {
      const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const indices = srcDoc.getPageIndices();
      const pages  = await outDoc.copyPages(srcDoc, indices);
      pages.forEach((page: any) => outDoc.addPage(page));
      vectorOk = true;
    } catch { /* fall through to canvas */ }

    if (!vectorOk) {
      const pdfjs = await getPDFJS();
      const doc   = await pdfjs.getDocument({ data: bytes }).promise;
      const SCALE = 2;
      for (let i = 1; i <= doc.numPages; i++) {
        const page  = await doc.getPage(i);
        const vp0   = page.getViewport({ scale: 1 });
        const vp    = page.getViewport({ scale: SCALE });
        const canvas = document.createElement('canvas');
        canvas.width  = vp.width;
        canvas.height = vp.height;
        await page.render({ canvasContext: canvas.getContext('2d')!, viewport: vp }).promise;
        const pngBytes = await new Promise<Uint8Array>((res, rej) =>
          canvas.toBlob(
            b => b ? b.arrayBuffer().then(ab => res(new Uint8Array(ab))) : rej(new Error('toBlob failed')),
            'image/png',
          ));
        const img     = await outDoc.embedPng(pngBytes);
        const pdfPage = outDoc.addPage([vp0.width, vp0.height]);
        pdfPage.drawImage(img, { x: 0, y: 0, width: vp0.width, height: vp0.height });
      }
    }
  }

  const outBytes = await outDoc.save();
  return new Blob([outBytes], { type: 'application/pdf' });
}
