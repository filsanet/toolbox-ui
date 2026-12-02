import type { PDFDocumentProxy } from 'pdfjs-dist';
import { renderThumbnail } from './render';

export interface PageCell {
  li: HTMLElement;
  button: HTMLButtonElement;
  caption: HTMLElement;
}

/**
 * Fill a grid with one cell per page, cloned from the component's
 * <template data-thumb-template>, then render thumbnails progressively.
 */
export function buildPageCells(
  grid: HTMLElement,
  template: HTMLTemplateElement,
  total: number,
  label: (index: number) => string,
  onClick: (index: number) => void,
): PageCell[] {
  grid.replaceChildren();
  const cells: PageCell[] = [];
  for (let i = 0; i < total; i++) {
    const li = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
    const button = li.querySelector('button')!;
    const caption = li.querySelector<HTMLElement>('.num')!;
    button.dataset.index = String(i);
    button.setAttribute('aria-label', label(i));
    button.addEventListener('click', () => onClick(i));
    caption.textContent = String(i + 1);
    li.style.animationDelay = `${Math.min(i, 20) * 25}ms`;
    grid.append(li);
    cells.push({ li, button, caption });
  }
  return cells;
}

export async function renderPageThumbnails(doc: PDFDocumentProxy, cells: PageCell[], cancelled: () => boolean) {
  for (let i = 0; i < cells.length; i++) {
    if (cancelled()) return;
    const canvas = await renderThumbnail(doc, i + 1, 180);
    const sheet = cells[i].li.querySelector<HTMLElement>('.sheet')!;
    sheet.style.aspectRatio = 'auto';
    sheet.replaceChildren(canvas);
  }
}
