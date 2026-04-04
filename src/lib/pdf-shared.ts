import { fmt, setStatus, makeOutputItem } from './utils';
export { fmt, setStatus, makeOutputItem };

// ── Lazy CDN loaders ──────────────────────────────────────────────────────────

let pdfjsLib: any = null;
export async function getPDFJS() {
  if (!pdfjsLib) {
    pdfjsLib = await import('https://unpkg.com/pdfjs-dist@5.6.205/build/pdf.min.mjs');
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://unpkg.com/pdfjs-dist@5.6.205/build/pdf.worker.min.mjs';
  }
  return pdfjsLib;
}

let pdfLibModule: any = null;
export async function getPDFLib() {
  if (!pdfLibModule) {
    await new Promise<void>((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js';
      s.onload = () => { pdfLibModule = (window as any).PDFLib; resolve(); };
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  return pdfLibModule;
}

let tesseractModule: any = null;
export async function getTesseract() {
  if (!tesseractModule) {
    const mod = await import('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.esm.min.js');
    tesseractModule = mod.default ?? mod;
  }
  return tesseractModule;
}

// ── Shared state ──────────────────────────────────────────────────────────────
// Module-level — each page bundle gets its own instance.

export const pdfState = {
  pdfDoc:        null as any,
  pdfFile:       null as File | null,
  selectedPages: new Set<number>(),
};

// ── UI helpers ────────────────────────────────────────────────────────────────

export function updateSelectionCount() {
  const total = pdfState.pdfDoc?.numPages ?? 0;
  const sel   = pdfState.selectedPages.size;
  const el    = document.getElementById('selection-count');
  if (el) el.textContent =
    sel === total ? `All ${total} pages selected` : `${sel} of ${total} pages selected`;
}

// ── PDF load + thumbnail render ───────────────────────────────────────────────

export async function loadPDF(file: File) {
  document.dispatchEvent(new CustomEvent('page-grid:expand'));
  document.getElementById('dz-pdf')!.hidden = true;
  document.getElementById('thumb-loading')!.hidden = false;
  document.getElementById('doc-view')!.hidden = false;
  document.getElementById('page-grid')!.innerHTML = '';
  document.getElementById('doc-name')!.textContent = file.name;
  document.getElementById('doc-meta')!.textContent = fmt(file.size);

  try {
    const lib = await getPDFJS();
    pdfState.pdfFile = file;
    pdfState.pdfDoc = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
    const n = pdfState.pdfDoc.numPages;
    document.getElementById('doc-meta')!.textContent = `${fmt(file.size)} · ${n} pages`;
    pdfState.selectedPages = new Set(Array.from({ length: n }, (_, i) => i + 1));
    await renderThumbs(n);
    updateSelectionCount();
  } catch (err: any) {
    setStatus('status-load', err.message, true);
  } finally {
    document.getElementById('thumb-loading')!.hidden = true;
  }
}

export async function renderThumbs(n: number) {
  const grid   = document.getElementById('page-grid')!;
  const THUMB_W = 100;

  for (let i = 1; i <= n; i++) {
    const thumb = document.createElement('div');
    thumb.className = 'page-thumb selected';
    thumb.dataset.page = String(i);
    thumb.innerHTML = `
      <div class="thumb-wrap">
        <div class="thumb-placeholder">⋯</div>
        <div class="thumb-check-indicator">✓</div>
      </div>
      <span class="thumb-num">Page ${i}</span>`;

    thumb.addEventListener('click', () => {
      if (pdfState.selectedPages.has(i)) {
        pdfState.selectedPages.delete(i);
        thumb.classList.remove('selected');
      } else {
        pdfState.selectedPages.add(i);
        thumb.classList.add('selected');
      }
      updateSelectionCount();
    });

    grid.appendChild(thumb);

    if (pdfState.pdfDoc) {
      pdfState.pdfDoc.getPage(i).then((page: any) => {
        const naturalVp = page.getViewport({ scale: 1 });
        const thumbWrap = thumb.querySelector<HTMLElement>('.thumb-wrap')!;
        thumbWrap.style.aspectRatio = `${naturalVp.width} / ${naturalVp.height}`;
        const vp     = page.getViewport({ scale: THUMB_W / naturalVp.width });
        const canvas = document.createElement('canvas');
        canvas.className = 'thumb-canvas';
        canvas.width  = vp.width;
        canvas.height = vp.height;
        page.render({ canvasContext: canvas.getContext('2d')!, viewport: vp }).promise.then(() => {
          const ph = thumb.querySelector('.thumb-placeholder');
          if (ph) thumbWrap.replaceChild(canvas, ph);
        });
      });
    }
  }
}

// ── Wiring helpers ────────────────────────────────────────────────────────────

export function setupPDFDropzone() {
  const dz    = document.getElementById('dz-pdf')!;
  const input = document.getElementById('pdf-input') as HTMLInputElement;

  dz.addEventListener('click', e => {
    if (!(e.target as HTMLElement).closest('label')) input.click();
  });
  dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('over'); });
  dz.addEventListener('dragleave', e => {
    if (!dz.contains(e.relatedTarget as Node)) dz.classList.remove('over');
  });
  dz.addEventListener('drop', e => {
    e.preventDefault(); dz.classList.remove('over');
    const f = e.dataTransfer?.files[0];
    if (f) loadPDF(f);
  });
  input.addEventListener('change', () => { if (input.files?.[0]) loadPDF(input.files[0]); });
}

export function setupChangePDF() {
  document.getElementById('btn-change-pdf')!.addEventListener('click', () => {
    pdfState.pdfDoc = null;
    pdfState.pdfFile = null;
    pdfState.selectedPages.clear();
    document.getElementById('doc-view')!.hidden = true;
    document.getElementById('dz-pdf')!.hidden = false;
    (document.getElementById('pdf-input') as HTMLInputElement).value = '';
  });
}

export function setupSelectAllNone() {
  document.getElementById('btn-select-all')!.addEventListener('click', () => {
    document.querySelectorAll<HTMLElement>('.page-thumb').forEach(t => {
      pdfState.selectedPages.add(parseInt(t.dataset.page!));
      t.classList.add('selected');
    });
    updateSelectionCount();
  });

  document.getElementById('btn-select-none')!.addEventListener('click', () => {
    document.querySelectorAll<HTMLElement>('.page-thumb').forEach(t => t.classList.remove('selected'));
    pdfState.selectedPages.clear();
    updateSelectionCount();
  });
}

// ── runStub (for unimplemented operations) ────────────────────────────────────

export async function runStub(
  btnId: string,
  statusId: string,
  outId: string,
  label: string,
  onDone: () => void,
) {
  const btn = document.getElementById(btnId) as HTMLButtonElement;
  if (!pdfState.pdfDoc) { setStatus(statusId, 'No PDF loaded.', true); return; }
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Processing…';
  setStatus(statusId, '');
  await new Promise(r => setTimeout(r, 800));
  onDone();
  document.getElementById(outId)!.hidden = false;
  setStatus(statusId, 'Done.');
  btn.disabled = false;
  btn.textContent = label;
}
