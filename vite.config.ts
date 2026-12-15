import { defineConfig } from 'vitest/config';

// Relative base works for `vite` / `vite preview` and for GitHub Pages.
// The Pages workflow overrides this with VITE_BASE=/<repo>/.
export default defineConfig({
  base: process.env.VITE_BASE || './',
  server: { host: '0.0.0.0', port: 5173 },
  preview: { host: '0.0.0.0', port: 4173 },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
