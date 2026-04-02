export const fmt = (b: number) =>
  b < 1e6 ? (b / 1024).toFixed(1) + ' KB' : (b / 1e6).toFixed(1) + ' MB';

export function setStatus(id: string, msg: string, isError = false) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  el.className = 'status-msg' + (isError ? ' error' : '');
}

export function makeOutputItem(name: string, size: string, blob?: Blob) {
  const item = document.createElement('div');
  item.className = 'output-item';
  item.innerHTML = `<span class="output-item-name">${name}</span><span class="output-item-size">${size}</span><button class="btn-dl">Download</button>`;
  if (blob) {
    item.querySelector('.btn-dl')!.addEventListener('click', () => {
      const url = URL.createObjectURL(blob);
      Object.assign(document.createElement('a'), { href: url, download: name }).click();
      URL.revokeObjectURL(url);
    });
  }
  return item;
}

export function setupDropzone(
  zone: HTMLElement,
  input: HTMLInputElement,
  onFile: (f: File) => void,
) {
  zone.addEventListener('click', e => {
    if (!(e.target as HTMLElement).closest('label')) input.click();
  });
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', e => {
    if (!zone.contains(e.relatedTarget as Node)) zone.classList.remove('over');
  });
  zone.addEventListener('drop', e => {
    e.preventDefault();
    zone.classList.remove('over');
    if (e.dataTransfer?.files[0]) onFile(e.dataTransfer.files[0]);
  });
  input.addEventListener('change', () => { if (input.files?.[0]) onFile(input.files[0]); });
}

export function showChip(chip: HTMLElement, dz: HTMLElement, file: File, meta = '') {
  dz.hidden = true;
  chip.hidden = false;
  chip.querySelector<HTMLElement>('.file-chip-name')!.textContent = file.name;
  chip.querySelector<HTMLElement>('.file-chip-meta')!.textContent =
    fmt(file.size) + (meta ? ' · ' + meta : '');
}
