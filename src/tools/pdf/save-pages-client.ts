import { extractPages, outputFilename } from './save-pages';
import { buildPageCells, renderPageThumbnails } from './page-grid';
import { mountSingleFile } from './single-file';
import { saveResults } from '../../lib/files/library';
import { fill, must, readStrings } from './ui';

export function mountSavePages(root: HTMLElement) {
  const s = readStrings<'pages' | 'page' | 'selected' | 'error' | 'loading' | 'saving' | 'action'>(root);
  const grid = must<HTMLOListElement>(root, '[data-grid]');
  const statusEl = must<HTMLElement>(root, '[data-status]');
  const countEl = must<HTMLElement>(root, '[data-count]');
  const saveBtn = must<HTMLButtonElement>(root, '[data-save]');
  const saveLabel = must<HTMLElement>(root, '[data-save-label]');
  const template = must<HTMLTemplateElement>(root, '[data-thumb-template]');

  let bytes: Uint8Array | null = null;
  let fileName = '';
  let total = 0;
  const selected = new Set<number>();

  const update = () => {
    countEl.textContent = fill(s.selected, { n: selected.size, total });
    saveBtn.disabled = selected.size === 0;
    for (const btn of grid.querySelectorAll<HTMLButtonElement>('button[data-index]')) {
      btn.setAttribute('aria-pressed', String(selected.has(Number(btn.dataset.index))));
    }
  };

  mountSingleFile(root, s, async ({ file, bytes: data, opened, stale }) => {
    bytes = data;
    fileName = file.name;
    total = opened.doc.numPages;
    selected.clear();
    statusEl.hidden = false;
    const cells = buildPageCells(grid, template, total, (i) => fill(s.page, { n: i + 1 }), (i) => {
      if (selected.has(i)) selected.delete(i);
      else selected.add(i);
      update();
    });
    update();
    // Render thumbnails progressively so the grid is usable straight away.
    await renderPageThumbnails(opened.doc, cells, stale);
    if (!stale()) statusEl.hidden = true;
  });

  must(root, '[data-select-all]').addEventListener('click', () => {
    for (let i = 0; i < total; i++) selected.add(i);
    update();
  });
  must(root, '[data-select-none]').addEventListener('click', () => {
    selected.clear();
    update();
  });
  saveBtn.addEventListener('click', async () => {
    if (!bytes || selected.size === 0) return;
    saveBtn.disabled = true;
    saveLabel.textContent = s.saving;
    try {
      const indices = [...selected];
      const out = await extractPages(bytes, indices);
      await saveResults({ tool: 'pdf-save-pages', source: fileName }, [{ name: outputFilename(fileName, indices), bytes: out }]);
    } finally {
      saveLabel.textContent = s.action;
      update();
    }
  });
}
