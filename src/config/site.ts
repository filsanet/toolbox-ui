/**
 * White-label settings, resolved at build time from environment variables.
 *
 *   PUBLIC_SITE_NAME    Product name shown in the UI and <title>   (default "tig-toolbox")
 *   PUBLIC_SITE_MARK    Short text in the square logo mark           (default "tig")
 *   PUBLIC_SITE_LOGO    Optional image path under /public replacing the text mark
 *   PUBLIC_SITE_ACCENT  Brand accent colour, any CSS colour          (default "#C8102E")
 */
export interface SiteConfig {
  name: string;
  mark: string;
  logo: string | null;
  accent: string;
}

export function resolveSiteConfig(env: Record<string, string | undefined>): SiteConfig {
  const pick = (key: string) => {
    const value = env[key]?.trim();
    return value ? value : undefined;
  };
  return {
    name: pick('PUBLIC_SITE_NAME') ?? 'tig-toolbox',
    mark: pick('PUBLIC_SITE_MARK') ?? 'tig',
    logo: pick('PUBLIC_SITE_LOGO') ?? null,
    accent: pick('PUBLIC_SITE_ACCENT') ?? '#C8102E',
  };
}

export const site: SiteConfig = resolveSiteConfig(import.meta.env);
