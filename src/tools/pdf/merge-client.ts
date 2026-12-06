import { mergePdfs, moveItem } from './merge';
import { saveResults } from '../../lib/files/library';
import { fill, formatBytes, must, pdfStem, readStrings } from './ui';

interface Item {
  id: number;
  file: File;
  bytes: Uint8Array;
  pages: number;
  preview: HTMLCanvasElement;
}

export function mountMerge(root: HTMLElement) {
  const s = readStrings<'pages' | 'total' | 'up' | 'down' | 'remove' | 'needTwo' | 'skipped' | 'working' | 'action'>(root);
  const empty = must<HTMLElement>(root, '[data-empty]');
  const loaded = must<HTMLElement>(root, '[data-loaded]');
  const list = must<HTMLOListElement>(root, '[data-files]');
  const template = must<HTMLTemplateElement>(root, '[data-row-template]');
  const countEl = must<HTMLElement>(root, '[data-count]');
  const hint = must<HTMLElement>(root, '[data-hint]');
  const errorEl = must<HTMLElement>(root, '[data-error]');
  const saveBtn = must<HTMLButtonElement>(root, '[data-save]');
  const saveLabel = must<HTMLElement>(root, '[data-save-label]');

  let items: Item[] = [];
  let nextId = 1;

  const render = () => {
    const hasItems = items.length > 0;
    empty.hidden = hasItems;
    loaded.hidden = !hasItems;
    const pages = items.reduce((n, it) => n + it.pages, 0);
    countEl.textContent = fill(s.total, { files: items.length, pages });
    hint.hidden = items.length !== 1;
    saveBtn.disabled = items.length < 2;

    // Reuse row elements by id so thumbnails aren't re-rendered on reorder.
    const existing = new Map([...list.children].map((li) => [Number((li as HTMLElement).dataset.id), li as HTMLElement]));
    const rows = items.map((item, index) => {
      let li = existing.get(item.id);
      if (!li) {
        li = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
        li.dataset.id = String(item.id);
        must(li, '.preview').append(item.preview);
        must(li, '.name').textContent = item.file.name;
        must(li, '.meta').textContent = `${fill(s.pages, { n: item.pages })} · ${formatBytes(item.file.size)}`;
        must(li, '[data-up]').addEventListener('click', () => move(item.id, -1, '[data-up]'));
        must(li, '[data-down]').addEventListener('click', () => move(item.id, 1, '[data-down]'));
        must(li, '[data-remove]').addEventListener('click', () => remove(item.id));
      }
      must(li, '.order').textContent = String(index + 1);
      const name = { name: item.file.name };
      const up = must<HTMLButtonElement>(li, '[data-up]');
      const down = must<HTMLButtonElement>(li, '[data-down]');
      up.setAttribute('aria-label', fill(s.up, name));
      down.setAttribute('aria-label', fill(s.down, name));
      must(li, '[data-remove]').setAttribute('aria-label', fill(s.remove, name));
      up.disabled = index === 0;
      down.disabled = index === items.length - 1;
      return li;
    });
    list.replaceChildren(...rows);
  };

  function move(id: number, delta: number, focusSelector: string) {
    const from = items.findIndex((it) => it.id === id);
    items = moveItem(items, from, delta);
    render();
    // Keep focus on the moved row's button (or its sibling if now disabled).
    const li = list.querySelector<HTMLElement>(`[data-id="${id}"]`);
    const btn = li?.querySelector<HTMLButtonElement>(focusSelector);
    (btn && !btn.disabled ? btn : li?.querySelector<HTMLButtonElement>('button:not(:disabled)'))?.focus();
  }

  function remove(id: number) {
    items = items.filter((it) => it.id !== id);
    render();
  }

  async function add(files: File[]) {
    errorEl.hidden = true;
    const { openPdf, renderThumbnail } = await import('./render');
    const skipped: string[] = [];
    for (const file of files) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const { doc, close } = await openPdf(bytes);
        const preview = await renderThumbnail(doc, 1, 44);
        items.push({ id: nextId++, file, bytes, pages: doc.numPages, preview });
        await close();
      } catch (err) {
        console.error(err);
        skipped.push(file.name);
      }
      render();
    }
    if (skipped.length) {
      errorEl.textContent = skipped.map((name) => fill(s.skipped, { name })).join(' ');
      errorEl.hidden = false;
    }
  }

  root.addEventListener('filechosen', (e) => add((e as CustomEvent<File[]>).detail));
  must<HTMLInputElement>(root, '[data-add]').addEventListener('change', (e) => {
    const input = e.currentTarget as HTMLInputElement;
    const files = [...(input.files ?? [])];
    if (files.length) root.dispatchEvent(new CustomEvent<File[]>('filechosen', { detail: files, bubbles: true }));
    input.value = '';
  });

  saveBtn.addEventListener('click', async () => {
    if (items.length < 2) return;
    saveBtn.disabled = true;
    saveLabel.textContent = s.working;
    try {
      const merged = await mergePdfs(items.map((it) => it.bytes));
      const source = items.length > 1 ? `${items[0].file.name} +${items.length - 1}` : items[0].file.name;
      await saveResults({ tool: 'pdf-merge', source }, [{ name: `${pdfStem(items[0].file.name)}_merged.pdf`, bytes: merged }]);
    } finally {
      saveLabel.textContent = s.action;
      render();
    }
  });
}
