// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({

  base: '/tig/toolbox',

  vite: {
    optimizeDeps: {
      exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
    },
    server: { 
      https: {
        key: './.mkcert/localhost+2-key.pem',
        cert: './.mkcert/localhost+2.pem',
      },
    },
  },
})


