import { GlobalWorkerOptions, getDocument, type PDFDocumentProxy } from 'pdfjs-dist';
// Bundled locally by Vite so the worker loads without network access.
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = workerUrl;

export interface OpenedPdf {
  doc: PDFDocumentProxy;
  /** Free the document and its worker resources. */
  close: () => Promise<void>;
}

export async function openPdf(bytes: Uint8Array): Promise<OpenedPdf> {
  // pdf.js transfers the buffer to its worker, so give it a copy.
  const task = getDocument({ data: bytes.slice() });
  return { doc: await task.promise, close: () => task.destroy() };
}

/** Render one page (1-based) into a canvas scaled to the given CSS width. */
export async function renderThumbnail(doc: PDFDocumentProxy, pageNumber: number, cssWidth: number): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const viewport = page.getViewport({ scale: (cssWidth / base.width) * dpr });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await page.render({ canvas, viewport }).promise;
  page.cleanup();
  return canvas;
}

/** Render a page to JPEG at the given resolution, keeping its size in points. */
export async function renderPageJpeg(doc: PDFDocumentProxy, pageNumber: number, dpi: number, quality: number) {
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: dpi / 72 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext('2d')!;
  // JPEG has no transparency: paint white first so empty areas don't turn black.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, viewport }).promise;
  page.cleanup();
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('JPEG encoding failed'))), 'image/jpeg', quality),
  );
  canvas.width = canvas.height = 0;
  return { jpeg: new Uint8Array(await blob.arrayBuffer()), width: base.width, height: base.height };
}
