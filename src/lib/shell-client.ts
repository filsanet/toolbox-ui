/** Client behaviour for the app shell: tool drawer, theme toggle, language memory. */

const STORE = { theme: 'tb-theme', drawer: 'tb-drawer', lang: 'tb-lang' } as const;

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable: state just won't persist */
  }
}

export type DrawerState = { open: boolean; family: string | null };

/**
 * Rail icon click: open the drawer on that family, or close it when that
 * family is already the focused one.
 */
export function nextDrawerState(state: DrawerState, clicked: string): DrawerState {
  if (state.open && state.family === clicked) return { open: false, family: null };
  return { open: true, family: clicked };
}

/** Tools whose name or family matches every word in the query. */
export function matchesQuery(haystack: string, query: string): boolean {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return words.every((w) => haystack.includes(w));
}

export function initShell(doc: Document = document) {
  const root = doc.documentElement;
  const railButtons = [...doc.querySelectorAll<HTMLButtonElement>('button[data-family]')];
  const groups = [...doc.querySelectorAll<HTMLElement>('[data-family-group]')];
  const current = railButtons.find((b) => b.hasAttribute('data-current'))?.dataset.family ?? null;
  let state: DrawerState = { open: root.dataset.drawer !== 'closed', family: current };

  const render = () => {
    root.dataset.drawer = state.open ? 'open' : 'closed';
    for (const b of railButtons) {
      b.setAttribute('aria-expanded', String(state.open && b.dataset.family === state.family));
    }
    for (const g of groups) g.toggleAttribute('data-focused', state.open && g.dataset.familyGroup === state.family);
  };

  for (const b of railButtons) {
    b.addEventListener('click', () => {
      state = nextDrawerState(state, b.dataset.family!);
      store(STORE.drawer, state.open ? 'open' : 'closed');
      render();
      if (state.open) {
        groups.find((g) => g.dataset.familyGroup === state.family)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });
  }

  doc.querySelector('[data-drawer-close]')?.addEventListener('click', () => {
    state = { open: false, family: null };
    store(STORE.drawer, 'closed');
    render();
  });

  const search = doc.querySelector<HTMLInputElement>('[data-drawer-search]');
  search?.addEventListener('input', () => {
    for (const g of groups) {
      const items = [...g.querySelectorAll<HTMLElement>('[data-tool-name]')];
      let any = false;
      for (const li of items) {
        const hit = matchesQuery(li.dataset.toolName ?? '', search.value);
        li.hidden = !hit;
        any ||= hit;
      }
      g.hidden = !any;
    }
  });

  const themeBtn = doc.querySelector<HTMLButtonElement>('[data-theme-toggle]');
  const syncThemeLabel = () => {
    if (!themeBtn) return;
    const dark = root.dataset.theme === 'dark';
    themeBtn.setAttribute('aria-label', (dark ? themeBtn.dataset.labelLight : themeBtn.dataset.labelDark) ?? '');
  };
  themeBtn?.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    store(STORE.theme, root.dataset.theme);
    syncThemeLabel();
  });
  syncThemeLabel();

  doc.querySelector<HTMLAnchorElement>('[data-lang-switch]')?.addEventListener('click', (e) => {
    store(STORE.lang, (e.currentTarget as HTMLElement).dataset.langSwitch!);
  });

  render();
}
