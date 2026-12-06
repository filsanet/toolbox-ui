import { defaultLocale, locales, ui, type Locale, type UiKey } from './ui';

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (locales as readonly string[]).includes(value);
}

/**
 * Fill a message template. `{name}` inserts a value; `{name|one|other}` picks
 * the singular or plural word by that value. Placeholder values such as "{n}"
 * are passed through untouched so a template can be filled again later.
 */
export function formatMessage(template: string, params: Record<string, string | number> = {}): string {
  return template
    .replace(/\{(\w+)\|([^|}]*)\|([^}]*)\}/g, (whole, name: string, one: string, other: string) => {
      const value = params[name];
      if (value === undefined || (typeof value === 'string' && value.startsWith('{'))) return whole;
      return Number(value) === 1 ? one : other;
    })
    .replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`));
}

/** Translate a key, filling placeholders from params (see formatMessage). */
export function useTranslations(lang: Locale) {
  return function t(key: UiKey, params: Record<string, string | number> = {}): string {
    const template: string = ui[lang][key] ?? ui[defaultLocale][key];
    return formatMessage(template, params);
  };
}

/** Pick a locale from browser preferences: any Japanese variant wins, else English. */
export function pickLocale(preferred: readonly string[], stored?: string | null): Locale {
  if (isLocale(stored)) return stored;
  for (const tag of preferred) {
    const base = tag.toLowerCase().split('-')[0];
    if (isLocale(base)) return base;
  }
  return defaultLocale;
}

/** Swap the locale segment of a path (after the configured base). */
export function swapLocale(pathname: string, to: Locale, base = '/'): string {
  const prefix = base.endsWith('/') ? base : `${base}/`;
  const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length) : pathname.replace(/^\//, '');
  const parts = rest.split('/');
  if (isLocale(parts[0])) parts[0] = to;
  else parts.unshift(to);
  return prefix + parts.join('/');
}
