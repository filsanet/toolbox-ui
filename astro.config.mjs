// @ts-check
import { defineConfig } from 'astro/config';

// SITE and BASE_PATH are set by CI so the same build can be served from
// GitHub Pages sub-paths (e.g. /toolbox-ui/ or /toolbox-ui/pr-preview/pr-12/).
// Locally both fall back to serving from the root.
// https://astro.build/config
export default defineConfig({
  site: process.env.SITE || undefined,
  base: process.env.BASE_PATH || '/',
});
