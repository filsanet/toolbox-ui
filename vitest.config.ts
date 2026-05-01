import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    exclude: ['src/**/*.browser.test.ts'],
    coverage: {
      provider: 'v8', // or 'istanbul'
      reporter: ['text', 'lcov', 'cobertura', 
        ['vitest-sonar-reporter', { outputFile: 'test-report.xml'}],
      ],
    },
  },
});
