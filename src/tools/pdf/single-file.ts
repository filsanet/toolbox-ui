import type { OpenedPdf } from './render';
import { fill, formatBytes, must } from './ui';

export interface LoadedPdf {
  file: File;
  bytes: Uint8Array;
  opened: OpenedPdf;
  /** True once a newer file has replaced this one; long work should stop. */
  stale: () => boolean;
}

/**
 * Wire up the shared single-PDF flow: drop zone → file bar, Replace button,
 * error message, and cancelling work for a file that has been replaced.
 */
export function mountSingleFile(
  root: HTMLElement,
  strings: { pages: string; error: string },
  onLoad: (loaded: LoadedPdf) => Promise<void> | void,
) {
  const empty = must<HTMLElement>(root, '[data-empty]');
  const loadedEl = must<HTMLElement>(root, '[data-loaded]');
  const errorEl = must<HTMLElement>(root, '[data-error]');
  let token = 0;
  let closeCurrent: (() => Promise<void>) | null = null;

  async function load(file: File) {
    const mine = ++token;
    const stale = () => mine !== token;
    errorEl.hidden = true;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { openPdf } = await import('./render');
      const opened = await openPdf(bytes);
      if (stale()) {
        await opened.close();
        return;
      }
      await closeCurrent?.().catch(() => {});
      closeCurrent = opened.close;
      must(root, '[data-file-name]').textContent = file.name;
      must(root, '[data-file-meta]').textContent = `${fill(strings.pages, { n: opened.doc.numPages })} · ${formatBytes(file.size)}`;
      empty.hidden = true;
      loadedEl.hidden = false;
      await onLoad({ file, bytes, opened, stale });
    } catch (err) {
      console.error(err);
      if (stale()) return;
      empty.hidden = false;
      loadedEl.hidden = true;
      errorEl.textContent = strings.error;
      errorEl.hidden = false;
    }
  }

  root.addEventListener('filechosen', (e) => load((e as CustomEvent<File[]>).detail[0]));
  must<HTMLInputElement>(root, '[data-replace]').addEventListener('change', (e) => {
    // Re-dispatch so the Files drawer keeps the new file too.
    const input = e.currentTarget as HTMLInputElement;
    if (input.files?.[0]) root.dispatchEvent(new CustomEvent<File[]>('filechosen', { detail: [input.files[0]], bubbles: true }));
    input.value = '';
  });
}
