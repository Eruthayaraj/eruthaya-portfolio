import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const page = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  build: {
    modulePreload: { polyfill: false },
    // Keep every asset a real file so the CSP never needs `data:` for fonts.
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      input: {
        main: page('./index.html'),
        admin: page('./admin/index.html'),
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
