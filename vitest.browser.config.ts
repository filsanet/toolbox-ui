import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';

export default defineConfig({
  optimizeDeps: {
    include: [
      'lamejs',
      'lamejs/src/js/MPEGMode.js',
      'lamejs/src/js/Lame.js',
      'lamejs/src/js/BitStream.js',
      'lamejs/src/js/Encoder.js',
      'lamejs/src/js/GainAnalysis.js',
      'lamejs/src/js/Quantize.js',
      'lamejs/src/js/QuantizePVT.js',
      'lamejs/src/js/Takehiro.js',
      'lamejs/src/js/VBRTag.js',
    ],
  },
  test: {
    include: ['src/**/*.browser.test.ts'],
    setupFiles: ['src/lib/test-browser-setup.ts'],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
    testTimeout: 120_000,
    fileParallelism: false,
  },
});
