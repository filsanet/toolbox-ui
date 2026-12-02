/** Client behaviour for the app shell: tool drawer, theme toggle, language memory. */

const STORE = { theme: 'tb-theme', lang: 'tb-lang' } as const;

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

export function initShell(doc: Document = document) {
  const root = doc.documentElement;
  const railButtons = [...doc.querySelectorAll<HTMLButtonElement>('button[data-family]')];
  const groups = [...doc.querySelectorAll<HTMLElement>('[data-family-group]')];
  // The drawer always starts hidden: only the rail and the main area show.
  let state: DrawerState = { open: false, family: null };
  let opener: HTMLButtonElement | null = null;

  const render = () => {
    root.dataset.drawer = state.open ? 'open' : 'closed';
    for (const b of railButtons) {
      b.setAttribute('aria-expanded', String(state.open && b.dataset.family === state.family));
    }
    for (const g of groups) g.toggleAttribute('data-focused', state.open && g.dataset.familyGroup === state.family);
  };
  const close = (returnFocus = false) => {
    state = { open: false, family: null };
    render();
    if (returnFocus) opener?.focus();
  };

  for (const b of railButtons) {
    b.addEventListener('click', () => {
      state = nextDrawerState(state, b.dataset.family!);
      opener = b;
      render();
    });
  }

  doc.querySelector('[data-drawer-close]')?.addEventListener('click', () => close(true));
  // Picking a tool hides the drawer again (the next page also starts with it hidden).
  for (const a of doc.querySelectorAll('[data-drawer-tool]')) a.addEventListener('click', () => close());
  doc.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.open) close(true);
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
