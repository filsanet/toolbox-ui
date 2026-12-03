import { saveResults } from '../../lib/files/library';
import { buildPageCells, renderPageThumbnails, type PageCell } from './page-grid';
import { mountSingleFile } from './single-file';
import { rangesFromStarts, splitFilename, splitPdf, startsEvery } from './split';
import { fill, must, pdfStem, readStrings } from './ui';

export function mountSplit(root: HTMLElement) {
  const s = readStrings<'pages' | 'startHere' | 'fileLabel' | 'summary' | 'error' | 'working' | 'action'>(root);
  const grid = must<HTMLOListElement>(root, '[data-grid]');
  const countEl = must<HTMLElement>(root, '[data-count]');
  const saveBtn = must<HTMLButtonElement>(root, '[data-save]');
  const saveLabel = must<HTMLElement>(root, '[data-save-label]');
  const template = must<HTMLTemplateElement>(root, '[data-thumb-template]');
  const everyInput = must<HTMLInputElement>(root, '[data-every-n]');

  let bytes: Uint8Array | null = null;
  let stem = 'document';
  let fileName = '';
  let total = 0;
  let cells: PageCell[] = [];
  const starts = new Set<number>();

  const update = () => {
    const ranges = rangesFromStarts(total, starts);
    countEl.textContent = fill(s.summary, { n: ranges.length });
    saveLabel.textContent = fill(s.action, { n: ranges.length });
    saveBtn.disabled = ranges.length < 2;
    ranges.forEach((range, k) => {
      for (let i = range.start; i <= range.end; i++) {
        const cell = cells[i];
        const isStart = i === range.start;
        cell.button.setAttribute('aria-pressed', String(isStart && i > 0));
        cell.li.dataset.group = String(k % 2);
        cell.caption.textContent = isStart ? `${fill(s.fileLabel, { n: k + 1 })} · ${i + 1}` : String(i + 1);
      }
    });
  };

  mountSingleFile(root, s, async ({ file, bytes: data, opened, stale }) => {
    bytes = data;
    stem = pdfStem(file.name);
    fileName = file.name;
    total = opened.doc.numPages;
    starts.clear();
    everyInput.max = String(Math.max(1, total - 1));
    cells = buildPageCells(grid, template, total, (i) => fill(s.startHere, { n: i + 1 }), (i) => {
      if (i === 0) return; // the first page always starts file 1
      if (starts.has(i)) starts.delete(i);
      else starts.add(i);
      update();
    });
    cells[0].button.disabled = true;
    update();
    await renderPageThumbnails(opened.doc, cells, stale);
  });

  must<HTMLFormElement>(root, '[data-every]').addEventListener('submit', (e) => {
    e.preventDefault();
    starts.clear();
    for (const i of startsEvery(total, Number(everyInput.value) || 1)) starts.add(i);
    update();
  });
  must(root, '[data-reset]').addEventListener('click', () => {
    starts.clear();
    update();
  });
  saveBtn.addEventListener('click', async () => {
    if (!bytes) return;
    const ranges = rangesFromStarts(total, starts);
    if (ranges.length < 2) return;
    saveBtn.disabled = true;
    saveLabel.textContent = s.working;
    try {
      const parts = await splitPdf(bytes, ranges);
      await saveResults(
        { tool: 'pdf-split', source: fileName },
        parts.map((bytes, k) => ({ name: splitFilename(stem, k + 1, ranges[k]), bytes })),
      );
    } finally {
      update();
    }
  });
}
