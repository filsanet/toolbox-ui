import { RASTER_SETTINGS, compressedFilename, optimizePdf, pdfFromImages, savingsPercent, type CompressLevel, type RasterPage } from './compress';
import { mountSingleFile, type LoadedPdf } from './single-file';
import { saveResults } from '../../lib/files/library';
import { downloadBytes, fill, formatBytes, must, pdfStem, readStrings } from './ui';

export function mountCompress(root: HTMLElement) {
  const s = readStrings<'pages' | 'error' | 'working' | 'saved' | 'grew'>(root);
  const runBtn = must<HTMLButtonElement>(root, '[data-run]');
  const progress = must<HTMLElement>(root, '[data-progress]');
  const result = must<HTMLElement>(root, '[data-result]');
  const note = must<HTMLElement>(root, '[data-image-note]');
  const levelInputs = [...root.querySelectorAll<HTMLInputElement>('[data-level]')];

  let current: LoadedPdf | null = null;
  let output: Uint8Array | null = null;

  const level = () => (levelInputs.find((i) => i.checked)?.value ?? 'balanced') as CompressLevel;
  const syncNote = () => (note.hidden = level() === 'optimize');
  for (const input of levelInputs) {
    input.addEventListener('change', () => {
      syncNote();
      result.hidden = true;
    });
  }
  syncNote();

  mountSingleFile(root, s, (loaded) => {
    current = loaded;
    output = null;
    result.hidden = true;
    progress.textContent = '';
  });

  runBtn.addEventListener('click', async () => {
    const job = current;
    if (!job) return;
    runBtn.disabled = true;
    result.hidden = true;
    try {
      const chosen = level();
      let bytes: Uint8Array;
      if (chosen === 'optimize') {
        bytes = await optimizePdf(job.bytes);
      } else {
        const { dpi, quality } = RASTER_SETTINGS[chosen];
        const { renderPageJpeg } = await import('./render');
        const total = job.opened.doc.numPages;
        const pages: RasterPage[] = [];
        for (let n = 1; n <= total; n++) {
          if (job.stale()) return;
          progress.textContent = fill(s.working, { n, total });
          pages.push(await renderPageJpeg(job.opened.doc, n, dpi, quality));
        }
        bytes = await pdfFromImages(pages);
      }
      if (job.stale()) return;
      output = bytes;
      const before = job.file.size;
      const pct = savingsPercent(before, bytes.length);
      must(root, '[data-before]').textContent = formatBytes(before);
      must(root, '[data-after]').textContent = formatBytes(bytes.length);
      must(root, '[data-saved]').textContent = pct > 0 ? fill(s.saved, { pct }) : '';
      must<HTMLElement>(root, '[data-grew]').hidden = pct > 0;
      result.hidden = false;
      await saveResults({ tool: 'pdf-compress', source: job.file.name }, [{ name: compressedFilename(pdfStem(job.file.name)), bytes }]);
    } finally {
      progress.textContent = '';
      runBtn.disabled = false;
    }
  });

  must(root, '[data-download]').addEventListener('click', () => {
    if (output && current) downloadBytes(output, compressedFilename(pdfStem(current.file.name)));
  });
}
