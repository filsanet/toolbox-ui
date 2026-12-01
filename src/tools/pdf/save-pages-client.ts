import { extractPages, outputFilename } from './save-pages';

type Strings = Record<'pages' | 'page' | 'selected' | 'error' | 'loading' | 'saving' | 'action', string>;

const fill = (template: string, params: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, k: string) => String(params[k] ?? ''));

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 ** 2).toFixed(1)} MB`;
}

export function downloadBytes(bytes: Uint8Array, filename: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function mountSavePages(root: HTMLElement) {
  const s = JSON.parse(root.dataset.strings ?? '{}') as Strings;
  const q = <T extends Element>(sel: string) => root.querySelector<T>(sel)!;
  const empty = q<HTMLElement>('[data-empty]');
  const loaded = q<HTMLElement>('[data-loaded]');
  const errorEl = q<HTMLElement>('[data-error]');
  const grid = q<HTMLOListElement>('[data-grid]');
  const statusEl = q<HTMLElement>('[data-status]');
  const countEl = q<HTMLElement>('[data-count]');
  const saveBtn = q<HTMLButtonElement>('[data-save]');
  const saveLabel = q<HTMLElement>('[data-save-label]');
  const template = q<HTMLTemplateElement>('[data-thumb-template]');

  let bytes: Uint8Array | null = null;
  let fileName = '';
  let total = 0;
  const selected = new Set<number>();
  let loadToken = 0;
  let closeCurrent: (() => Promise<void>) | null = null;

  const update = () => {
    countEl.textContent = fill(s.selected, { n: selected.size, total });
    saveBtn.disabled = selected.size === 0;
    for (const btn of grid.querySelectorAll<HTMLButtonElement>('button[data-index]')) {
      btn.setAttribute('aria-pressed', String(selected.has(Number(btn.dataset.index))));
    }
  };

  async function load(file: File) {
    const token = ++loadToken;
    errorEl.hidden = true;
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      const { openPdf, renderThumbnail } = await import('./render');
      const opened = await openPdf(data);
      if (token !== loadToken) {
        await opened.close();
        return;
      }
      await closeCurrent?.().catch(() => {});
      closeCurrent = opened.close;
      const doc = opened.doc;
      bytes = data;
      fileName = file.name;
      total = doc.numPages;
      selected.clear();
      grid.replaceChildren();
      q('[data-file-name]').textContent = file.name;
      q('[data-file-meta]').textContent = `${fill(s.pages, { n: total })} · ${formatBytes(file.size)}`;
      empty.hidden = true;
      loaded.hidden = false;
      statusEl.hidden = false;
      update();

      const cells: HTMLElement[] = [];
      for (let i = 0; i < total; i++) {
        const li = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
        const btn = li.querySelector('button')!;
        btn.dataset.index = String(i);
        btn.setAttribute('aria-label', fill(s.page, { n: i + 1 }));
        btn.addEventListener('click', () => {
          if (selected.has(i)) selected.delete(i);
          else selected.add(i);
          update();
        });
        li.querySelector('.num')!.textContent = String(i + 1);
        li.style.animationDelay = `${Math.min(i, 20) * 25}ms`;
        grid.append(li);
        cells.push(li);
      }
      // Render thumbnails progressively so the grid is usable straight away.
      for (let i = 0; i < total; i++) {
        if (token !== loadToken) return;
        const canvas = await renderThumbnail(doc, i + 1, 180);
        const sheet = cells[i].querySelector('.sheet') as HTMLElement;
        sheet.style.aspectRatio = 'auto';
        sheet.replaceChildren(canvas);
      }
      statusEl.hidden = true;
    } catch (err) {
      console.error(err);
      if (token !== loadToken) return;
      empty.hidden = false;
      loaded.hidden = true;
      errorEl.textContent = s.error;
      errorEl.hidden = false;
    }
  }

  root.addEventListener('filechosen', (e) => load((e as CustomEvent<File>).detail));
  q<HTMLInputElement>('[data-replace]').addEventListener('change', (e) => {
    const input = e.currentTarget as HTMLInputElement;
    if (input.files?.[0]) load(input.files[0]);
    input.value = '';
  });
  q('[data-select-all]').addEventListener('click', () => {
    for (let i = 0; i < total; i++) selected.add(i);
    update();
  });
  q('[data-select-none]').addEventListener('click', () => {
    selected.clear();
    update();
  });
  saveBtn.addEventListener('click', async () => {
    if (!bytes || selected.size === 0) return;
    saveBtn.disabled = true;
    saveLabel.textContent = s.saving;
    try {
      const indices = [...selected];
      downloadBytes(await extractPages(bytes, indices), outputFilename(fileName, indices));
    } finally {
      saveLabel.textContent = s.action;
      update();
    }
  });
}
