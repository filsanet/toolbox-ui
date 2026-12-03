/** Client behaviour for the Files drawer (My files, Results, menus, toast). */
import { formatMessage as fill } from '../../i18n/utils';
import { formatBytes } from '../../tools/pdf/ui';
import { createZip } from '../zip';
import { ageParts, applyRename, groupResults, isDuplicateUpload, matchesAccept, uniqueName, uploadsNewestFirst } from './logic';
import { RESULTS_EVENT, downloadBlob, fromLibrary, library, type ResultsSavedDetail } from './library';
import { newId, toFile, type StoredFile } from './store';

const KEYS = { open: 'tb-files-open', unseen: 'tb-files-unseen' } as const;

interface ToolRef {
  id: string;
  label: string;
  accept: string;
  multiple: boolean;
  href: string;
}

type Strings = Record<
  | 'usableIn' | 'openInTool' | 'addToTool' | 'pick' | 'resultBadge' | 'download' | 'more' | 'select' | 'openIn'
  | 'moveToMine' | 'rename' | 'renameLabel' | 'delete' | 'saved' | 'storage' | 'ageNow' | 'ageMinute' | 'ageHour'
  | 'ageDay' | 'runTitle',
  string
>;

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable */
  }
};

function must<T extends Element>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element ${selector}`);
  return el;
}

const extension = (name: string) => {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1, dot + 5) : '';
};
const stem = (name: string) => name.replace(/\.[^.]+$/, '') || 'file';

async function zipOf(files: StoredFile[]): Promise<Blob> {
  const taken: string[] = [];
  const entries = [];
  for (const f of files) {
    const name = uniqueName(f.name, taken);
    taken.push(name);
    entries.push({ name, data: new Uint8Array(await f.blob.arrayBuffer()) });
  }
  return new Blob([createZip(entries) as BlobPart], { type: 'application/zip' });
}

export function initFilesDrawer(doc: Document = document) {
  const found = doc.querySelector<HTMLElement>('[data-files-drawer]');
  if (!found) return;
  const drawer: HTMLElement = found;
  const s = JSON.parse(drawer.dataset.strings ?? '{}') as Strings;
  const tools = JSON.parse(drawer.dataset.tools ?? '[]') as ToolRef[];
  const html = doc.documentElement;
  const lib = library();

  const toggleBtn = doc.querySelector<HTMLButtonElement>('[data-files-toggle]');
  const railBadge = doc.querySelector<HTMLElement>('[data-files-badge]');
  const inner = must<HTMLElement>(drawer, '[data-files-drop]');
  const tabs = [...drawer.querySelectorAll<HTMLButtonElement>('[data-files-tab]')];
  const panels = [...drawer.querySelectorAll<HTMLElement>('[data-files-panel]')];
  const usableSection = must<HTMLElement>(drawer, '[data-usable-section]');
  const usableTitle = must<HTMLElement>(drawer, '[data-usable-title]');
  const usableList = must<HTMLElement>(drawer, '[data-usable-list]');
  const otherSection = must<HTMLElement>(drawer, '[data-other-section]');
  const otherTitle = must<HTMLElement>(drawer, '[data-other-title]');
  const otherList = must<HTMLElement>(drawer, '[data-other-list]');
  const emptyMine = must<HTMLElement>(drawer, '[data-empty-mine]');
  const useFoot = must<HTMLElement>(drawer, '[data-use-foot]');
  const useBtn = must<HTMLButtonElement>(drawer, '[data-use]');
  const runsEl = must<HTMLElement>(drawer, '[data-runs]');
  const emptyResults = must<HTMLElement>(drawer, '[data-empty-results]');
  const downloadAllBtn = must<HTMLButtonElement>(drawer, '[data-download-all]');
  const storageEl = must<HTMLElement>(drawer, '[data-storage]');
  const clearBtn = must<HTMLButtonElement>(drawer, '[data-clear]');
  const clearConfirm = must<HTMLElement>(drawer, '[data-clear-confirm]');
  const menu = must<HTMLElement>(drawer, '[data-menu]');
  const rowTemplate = must<HTMLTemplateElement>(drawer, '[data-row-template]');
  const toast = must<HTMLElement>(doc, '[data-toast]');

  // The tool on this page, if it takes files.
  const toolEl = doc.querySelector<HTMLElement>('[data-file-tool]');
  const current =
    toolEl?.dataset.accept && doc.querySelector('[data-file-target]')
      ? {
          id: toolEl.dataset.toolId ?? '',
          label: toolEl.dataset.toolLabel ?? '',
          accept: toolEl.dataset.accept,
          multiple: toolEl.dataset.multiple === 'true',
        }
      : null;

  let files: StoredFile[] = [];
  let tab: 'mine' | 'results' = 'mine';
  const picked: string[] = [];
  const fresh = new Set<string>();
  let renaming: string | null = null;
  let menuFor: HTMLButtonElement | null = null;

  /* ---------- open / close ---------- */

  const isOpen = () => html.dataset.library === 'open';
  const setOpen = (open: boolean, moveFocus = false) => {
    html.dataset.library = open ? 'open' : 'closed';
    write(KEYS.open, open ? '1' : '0');
    toggleBtn?.setAttribute('aria-expanded', String(open));
    drawer.inert = !open;
    if (!open) closeMenu();
    if (open && tab === 'results') setUnseen(0);
    if (moveFocus) (open ? tabs.find((t) => t.dataset.filesTab === tab) : toggleBtn)?.focus();
  };
  toggleBtn?.addEventListener('click', () => setOpen(!isOpen(), true));
  must(drawer, '[data-files-close]').addEventListener('click', () => setOpen(false, true));

  /* ---------- unseen results badge on the rail ---------- */

  const setUnseen = (n: number) => {
    write(KEYS.unseen, String(n));
    if (!railBadge) return;
    railBadge.textContent = n > 9 ? '9+' : String(n);
    railBadge.hidden = n === 0;
  };
  const unseen = () => Number(read(KEYS.unseen)) || 0;

  /* ---------- tabs ---------- */

  const setTab = (next: 'mine' | 'results', focus = false) => {
    tab = next;
    for (const t of tabs) {
      const on = t.dataset.filesTab === next;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    }
    for (const p of panels) p.hidden = p.dataset.filesPanel !== next;
    closeMenu();
    if (next === 'results' && isOpen()) setUnseen(0);
  };
  for (const t of tabs) {
    t.addEventListener('click', () => setTab(t.dataset.filesTab as 'mine' | 'results'));
    t.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') setTab(tab === 'mine' ? 'results' : 'mine', true);
    });
  }

  /* ---------- rendering ---------- */

  const age = (then: number) => {
    const { value, unit } = ageParts(then, Date.now());
    if (unit === 'second') return s.ageNow;
    return fill(unit === 'minute' ? s.ageMinute : unit === 'hour' ? s.ageHour : s.ageDay, { n: value });
  };
  const toolLabel = (id: string) => tools.find((t) => t.id === id)?.label ?? id;

  function row(f: StoredFile, opts: { pick?: boolean; dim?: boolean; badge?: boolean } = {}): HTMLElement {
    const li = rowTemplate.content.firstElementChild!.cloneNode(true) as HTMLElement;
    li.dataset.id = f.id;
    const pick = must<HTMLInputElement>(li, '[data-pick]');
    pick.hidden = !opts.pick;
    if (opts.pick) {
      pick.checked = picked.includes(f.id);
      pick.setAttribute('aria-label', fill(s.select, { name: f.name }));
      pick.addEventListener('change', () => togglePick(f.id, pick.checked));
      li.toggleAttribute('data-picked', pick.checked);
    } else {
      pick.remove();
    }
    li.toggleAttribute('data-dim', !!opts.dim);
    li.toggleAttribute('data-fresh', fresh.has(f.id));
    must(li, '.type').textContent = extension(f.name);
    const nameEl = must<HTMLElement>(li, '[data-name]');
    nameEl.textContent = f.name;
    nameEl.title = f.name;
    must(li, '[data-meta]').textContent = `${formatBytes(f.size)} · ${age(f.createdAt)}`;
    const badge = must<HTMLElement>(li, '[data-badge]');
    badge.hidden = !opts.badge;
    badge.textContent = s.resultBadge;
    const dl = must<HTMLButtonElement>(li, '[data-download]');
    dl.setAttribute('aria-label', fill(s.download, { name: f.name }));
    dl.title = fill(s.download, { name: f.name });
    dl.addEventListener('click', () => downloadBlob(f.blob, f.name));
    const more = must<HTMLButtonElement>(li, '[data-more]');
    more.setAttribute('aria-label', fill(s.more, { name: f.name }));
    more.setAttribute('aria-expanded', 'false');
    more.addEventListener('click', () => (menuFor === more ? closeMenu() : openMenu(f, more)));
    if (renaming === f.id) startRename(li, f);
    return li;
  }

  function render() {
    const uploads = uploadsNewestFirst(files);
    const results = files.filter((f) => f.kind === 'result').sort((a, b) => b.createdAt - a.createdAt);
    const runs = groupResults(files);
    must(drawer, '[data-count-mine]').textContent = uploads.length ? `· ${uploads.length}` : '';
    must(drawer, '[data-count-results]').textContent = results.length ? `· ${results.length}` : '';

    // My files: what this tool can use (uploads and results), then everything else.
    const usable = current ? [...uploads, ...results].filter((f) => matchesAccept(f, current.accept)) : [];
    const other = current ? uploads.filter((f) => !matchesAccept(f, current.accept)) : uploads;
    for (let i = picked.length - 1; i >= 0; i--) if (!usable.some((f) => f.id === picked[i])) picked.splice(i, 1);
    usableSection.hidden = usable.length === 0;
    if (current) usableTitle.textContent = fill(s.usableIn, { tool: current.label });
    usableList.replaceChildren(...usable.map((f) => row(f, { pick: true, badge: f.kind === 'result' })));
    otherSection.hidden = other.length === 0;
    otherTitle.hidden = !current;
    otherList.replaceChildren(...other.map((f) => row(f, { dim: !!current })));
    emptyMine.hidden = uploads.length > 0 || usable.length > 0;
    useFoot.hidden = usable.length === 0;
    updateUse();

    // Results, one group per run.
    runsEl.replaceChildren(
      ...runs.map((run) => {
        const section = doc.createElement('section');
        section.className = 'run';
        const title = doc.createElement('h3');
        title.className = 'run-title';
        const label = doc.createElement('span');
        label.textContent = fill(s.runTitle, { tool: toolLabel(run.tool), source: run.source });
        const when = doc.createElement('span');
        when.className = 'run-age';
        when.textContent = age(run.createdAt);
        title.append(label, when);
        const list = doc.createElement('ul');
        list.className = 'list';
        list.append(...run.files.map((f) => row(f)));
        section.append(title, list);
        return section;
      }),
    );
    emptyResults.hidden = runs.length > 0;
    downloadAllBtn.disabled = runs.length === 0;

    storageEl.textContent = fill(s.storage, { used: formatBytes(files.reduce((n, f) => n + f.size, 0)) });
    clearBtn.hidden = files.length === 0 || !clearConfirm.hidden;
    if (files.length === 0) clearConfirm.hidden = true;
    // Flash new rows once.
    if (fresh.size) setTimeout(() => fresh.clear(), 1600);
  }

  function updateUse() {
    if (!current) return;
    for (const li of usableList.querySelectorAll<HTMLElement>('[data-id]')) {
      const on = picked.includes(li.dataset.id!);
      li.toggleAttribute('data-picked', on);
      const box = li.querySelector<HTMLInputElement>('[data-pick]');
      if (box) box.checked = on;
    }
    useBtn.disabled = picked.length === 0;
    useBtn.textContent =
      picked.length === 0
        ? s.pick
        : current.multiple
          ? fill(s.addToTool, { n: picked.length, tool: current.label })
          : fill(s.openInTool, { tool: current.label });
  }

  function togglePick(id: string, on: boolean) {
    const at = picked.indexOf(id);
    if (on && at < 0) {
      if (!current?.multiple) picked.length = 0;
      picked.push(id);
    } else if (!on && at >= 0) {
      picked.splice(at, 1);
    }
    updateUse();
  }

  async function refresh() {
    files = await lib.list();
    render();
  }
  lib.onChange(refresh);

  /* ---------- handing files to the tool ---------- */

  function useFiles(list: StoredFile[]) {
    const target = doc.querySelector<HTMLElement>('[data-file-target]');
    if (!target || !current || list.length === 0) return;
    const chosen = (current.multiple ? list : list.slice(0, 1)).map(toFile);
    for (const f of chosen) fromLibrary.add(f);
    target.dispatchEvent(new CustomEvent<File[]>('filechosen', { detail: chosen, bubbles: true }));
  }

  useBtn.addEventListener('click', () => {
    useFiles(picked.map((id) => files.find((f) => f.id === id)).filter((f): f is StoredFile => !!f));
    picked.length = 0;
    updateUse();
    // On narrow screens the drawer covers the tool; get out of the way.
    if (matchMedia('(max-width: 900px)').matches) setOpen(false);
  });

  function openIn(f: StoredFile, t: ToolRef) {
    if (current && t.id === current.id) {
      useFiles([f]);
      return;
    }
    location.href = `${t.href}?files=${encodeURIComponent(f.id)}`;
  }

  /* ---------- storing uploads ---------- */

  let persistAsked = false;
  async function addUploads(list: File[]) {
    if (list.length === 0) return;
    const existing = await lib.list();
    const now = Date.now();
    const added: StoredFile[] = [];
    for (const [i, file] of list.entries()) {
      if (isDuplicateUpload([...existing, ...added], file)) continue;
      added.push({
        id: newId(),
        name: file.name,
        type: file.type,
        size: file.size,
        lastModified: file.lastModified,
        kind: 'upload',
        createdAt: now + i,
        blob: file,
      });
    }
    for (const f of added) fresh.add(f.id);
    await lib.add(added);
    if (!persistAsked && added.length) {
      persistAsked = true;
      // Ask the browser not to evict the library under storage pressure.
      navigator.storage?.persist?.().catch(() => {});
    }
  }

  // Anything a tool receives from the user is kept in My files.
  doc.addEventListener('filechosen', (e) => {
    const list = ((e as CustomEvent<File[]>).detail ?? []).filter((f) => !fromLibrary.has(f));
    addUploads(list).catch(console.error);
  });
  const addInput = must<HTMLInputElement>(drawer, '[data-files-add]');
  addInput.addEventListener('change', () => {
    addUploads([...(addInput.files ?? [])]).catch(console.error);
    addInput.value = '';
  });
  inner.addEventListener('dragover', (e) => {
    if (!e.dataTransfer?.types.includes('Files')) return;
    e.preventDefault();
    inner.dataset.over = '';
  });
  inner.addEventListener('dragleave', (e) => {
    if (!inner.contains(e.relatedTarget as Node)) delete inner.dataset.over;
  });
  inner.addEventListener('drop', (e) => {
    e.preventDefault();
    delete inner.dataset.over;
    setTab('mine');
    addUploads([...(e.dataTransfer?.files ?? [])]).catch(console.error);
  });

  /* ---------- row menu ---------- */

  function menuButton(text: string, action: () => void, className?: string) {
    const b = doc.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    b.tabIndex = -1;
    b.textContent = text;
    if (className) b.className = className;
    b.addEventListener('click', () => {
      closeMenu(false);
      action();
    });
    return b;
  }

  function openMenu(f: StoredFile, anchor: HTMLButtonElement) {
    closeMenu(false);
    const items: HTMLElement[] = [];
    const targets = tools.filter((t) => matchesAccept(f, t.accept));
    if (targets.length) {
      const label = doc.createElement('div');
      label.className = 'menu-label';
      label.textContent = s.openIn;
      items.push(label, ...targets.map((t) => menuButton(t.label, () => openIn(f, t))));
      const sep = doc.createElement('div');
      sep.className = 'menu-sep';
      items.push(sep);
    }
    if (f.kind === 'result') {
      items.push(menuButton(s.moveToMine, () => lib.update(f.id, { kind: 'upload', run: undefined, createdAt: Date.now() })));
    }
    items.push(
      menuButton(s.rename, () => {
        renaming = f.id;
        render();
      }),
      menuButton(s.delete, () => lib.remove(f.id), 'menu-danger'),
    );
    menu.replaceChildren(...items);
    menu.hidden = false;
    menuFor = anchor;
    anchor.setAttribute('aria-expanded', 'true');
    // Position under the button, flipping up when it would overflow.
    const box = inner.getBoundingClientRect();
    const a = anchor.getBoundingClientRect();
    menu.style.right = `${box.right - a.right}px`;
    const below = a.bottom - box.top + 4;
    const height = menu.offsetHeight;
    menu.style.top = `${below + height > box.height ? Math.max(8, a.top - box.top - height - 4) : below}px`;
    menu.querySelector<HTMLButtonElement>('button')?.focus();
  }

  function closeMenu(returnFocus = true) {
    if (menu.hidden) return;
    menu.hidden = true;
    menuFor?.setAttribute('aria-expanded', 'false');
    if (returnFocus && menu.contains(doc.activeElement)) menuFor?.focus();
    menuFor = null;
  }

  menu.addEventListener('keydown', (e) => {
    const buttons = [...menu.querySelectorAll<HTMLButtonElement>('button')];
    const at = buttons.indexOf(doc.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      buttons[(at + step + buttons.length) % buttons.length]?.focus();
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      closeMenu();
    } else if (e.key === 'Tab') {
      closeMenu(false);
    }
  });
  doc.addEventListener('pointerdown', (e) => {
    const t = e.target as Node;
    if (!menu.hidden && !menu.contains(t) && !menuFor?.contains(t)) closeMenu(false);
  });

  /* ---------- rename ---------- */

  function startRename(li: HTMLElement, f: StoredFile) {
    const nameEl = must<HTMLElement>(li, '[data-name]');
    const input = doc.createElement('input');
    input.className = 'rename';
    input.value = f.name;
    input.setAttribute('aria-label', fill(s.renameLabel, { name: f.name }));
    nameEl.replaceWith(input);
    let done = false;
    const finish = (save: boolean) => {
      if (done) return;
      done = true;
      renaming = null;
      const next = save ? applyRename(f.name, input.value) : null;
      if (next && next !== f.name) lib.update(f.id, { name: next });
      else render();
      requestAnimationFrame(() => drawer.querySelector<HTMLElement>(`[data-id="${f.id}"] [data-more]`)?.focus());
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') finish(true);
      if (e.key === 'Escape') {
        e.stopPropagation();
        finish(false);
      }
    });
    input.addEventListener('blur', () => finish(true));
    requestAnimationFrame(() => {
      input.focus();
      const dot = f.name.lastIndexOf('.');
      input.setSelectionRange(0, dot > 0 ? dot : f.name.length);
    });
  }

  /* ---------- results downloads, clear ---------- */

  downloadAllBtn.addEventListener('click', async () => {
    const results = groupResults(files).flatMap((r) => r.files);
    if (results.length) downloadBlob(await zipOf(results), 'results.zip');
  });

  clearBtn.addEventListener('click', () => {
    clearBtn.hidden = true;
    clearConfirm.hidden = false;
    must<HTMLButtonElement>(clearConfirm, '[data-clear-no]').focus();
  });
  must(clearConfirm, '[data-clear-no]').addEventListener('click', () => {
    clearConfirm.hidden = true;
    clearBtn.hidden = false;
    clearBtn.focus();
  });
  must(clearConfirm, '[data-clear-yes]').addEventListener('click', async () => {
    clearConfirm.hidden = true;
    picked.length = 0;
    await lib.clear();
    setUnseen(0);
  });

  /* ---------- toast after a tool saves results ---------- */

  let toastTimer = 0;
  let toastRun: ResultsSavedDetail | null = null;
  const hideToast = () => {
    toast.hidden = true;
    toastRun = null;
  };
  doc.addEventListener(RESULTS_EVENT, (e) => {
    const detail = (e as CustomEvent<ResultsSavedDetail>).detail;
    for (const id of detail.ids) fresh.add(id);
    if (!(isOpen() && tab === 'results')) setUnseen(unseen() + detail.ids.length);
    toastRun = detail;
    must(toast, '[data-toast-text]').textContent = fill(s.saved, { n: detail.ids.length });
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(hideToast, 10_000);
  });
  toast.addEventListener('pointerenter', () => clearTimeout(toastTimer));
  toast.addEventListener('focusin', () => clearTimeout(toastTimer));
  toast.addEventListener('pointerleave', () => (toastTimer = window.setTimeout(hideToast, 4000)));
  must(toast, '[data-toast-download]').addEventListener('click', async () => {
    if (!toastRun) return;
    const run = toastRun;
    const list = (await lib.list()).filter((f) => run.ids.includes(f.id)).sort((a, b) => a.createdAt - b.createdAt);
    if (list.length === 1) downloadBlob(list[0].blob, list[0].name);
    else if (list.length > 1) downloadBlob(await zipOf(list), `${stem(run.source)}_${run.tool.replace(/^\w+-/, '')}.zip`);
  });
  must(toast, '[data-toast-show]').addEventListener('click', () => {
    hideToast();
    setTab('results');
    setOpen(true);
    setUnseen(0);
    runsEl.querySelector<HTMLElement>('[data-more]')?.focus();
  });

  doc.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !toast.hidden) hideToast();
  });

  /* ---------- start ---------- */

  setTab('mine');
  setOpen(isOpen());
  setUnseen(unseen());

  refresh()
    .then(async () => {
      // "Open in" from another page: ?files=id,id
      const url = new URL(location.href);
      const ids = url.searchParams.get('files')?.split(',').filter(Boolean) ?? [];
      if (ids.length === 0) return;
      url.searchParams.delete('files');
      history.replaceState(history.state, '', url);
      useFiles(ids.map((id) => files.find((f) => f.id === id)).filter((f): f is StoredFile => !!f));
    })
    .catch(console.error);

  // Keep "5 min ago" labels fresh while the drawer is open.
  setInterval(() => {
    if (isOpen() && !renaming && menu.hidden) render();
  }, 60_000);
}
