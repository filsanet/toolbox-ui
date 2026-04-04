export const fmt = (b: number) =>
  b < 1e6 ? (b / 1024).toFixed(1) + ' KB' : (b / 1e6).toFixed(1) + ' MB';

/** "mm:ss" — for recording timers */
export function fmtTimeMSS(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = Math.floor(totalSeconds % 60);
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

/** "m:ss.d" — for scrubber time labels (one decimal) */
export function fmtTimeMS(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = (totalSeconds % 60).toFixed(1).padStart(4, '0');
  return `${m}:${s}`;
}

/** "YYYYMMDD-hhmmss" — for recording filenames */
export function nowStamp(): string {
  const d = new Date();
  return (
    String(d.getFullYear()) +
    String(d.getMonth() + 1).padStart(2, '0') +
    String(d.getDate()).padStart(2, '0') +
    '-' +
    String(d.getHours()).padStart(2, '0') +
    String(d.getMinutes()).padStart(2, '0') +
    String(d.getSeconds()).padStart(2, '0')
  );
}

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

/**
 * Restore a <select> value from localStorage and save on change.
 * Key is derived from the element's id, so ids must be stable across pages.
 */
export function persistSelect(el: HTMLSelectElement): void {
  const key = 'pref:' + el.id;
  const saved = localStorage.getItem(key);
  if (saved && [...el.options].some(o => o.value === saved)) el.value = saved;
  el.addEventListener('change', () => localStorage.setItem(key, el.value));
}

