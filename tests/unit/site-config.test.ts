import { describe, expect, it } from 'vitest';
import { resolveSiteConfig } from '../../src/config/site';

describe('resolveSiteConfig', () => {
  it('uses tig-toolbox defaults', () => {
    expect(resolveSiteConfig({})).toEqual({ name: 'tig-toolbox', mark: 'tig', logo: null, accent: '#C8102E' });
  });
  it('takes white-label values from the environment', () => {
    const c = resolveSiteConfig({ PUBLIC_SITE_NAME: 'Acme Tools', PUBLIC_SITE_MARK: 'AT', PUBLIC_SITE_ACCENT: '#0055aa', PUBLIC_SITE_LOGO: '/logo.svg' });
    expect(c).toEqual({ name: 'Acme Tools', mark: 'AT', logo: '/logo.svg', accent: '#0055aa' });
  });
  it('ignores blank values', () => {
    expect(resolveSiteConfig({ PUBLIC_SITE_NAME: '  ' }).name).toBe('tig-toolbox');
  });
});
