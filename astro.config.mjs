// @ts-check
import { defineConfig } from 'astro/config';

// Static, server-less build. Everything (fonts, wasm, workers) is bundled
// locally so the site works on an intranet with no CDN access, and offline.
export default defineConfig({
  output: 'static',
  // SITE and BASE_PATH are set by CI for GitHub Pages sub-paths (e.g. /toolbox-ui/).
  site: process.env.SITE || undefined,
  base: process.env.BASE_PATH || '/',
  trailingSlash: 'always',
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'ja'],
    routing: { prefixDefaultLocale: true, redirectToDefaultLocale: false },
  },
  build: { format: 'directory' },
  vite: {
    // pdf.js ships modern syntax; keep it out of dependency pre-bundling.
    optimizeDeps: { exclude: ['pdfjs-dist'] },
    build: { target: 'es2022' },
  },
});
