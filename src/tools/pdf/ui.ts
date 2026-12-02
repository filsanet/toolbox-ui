/** Small browser helpers shared by the PDF tool clients. */

import { formatMessage } from '../../i18n/utils';

export const fill = (template: string, params: Record<string, string | number>) => formatMessage(template, params);

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 ** 2).toFixed(1)} MB`;
}

export function downloadBytes(bytes: Uint8Array, filename: string, type = 'application/pdf') {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Read the JSON strings a component put in data-strings. */
export function readStrings<K extends string>(root: HTMLElement): Record<K, string> {
  return JSON.parse(root.dataset.strings ?? '{}') as Record<K, string>;
}

/** querySelector that throws when the element is missing (a template bug). */
export function must<T extends Element>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element ${selector}`);
  return el;
}

/** Strip a trailing .pdf; fall back to "document". */
export function pdfStem(name: string): string {
  return name.replace(/\.pdf$/i, '') || 'document';
}
