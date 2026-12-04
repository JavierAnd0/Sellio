import { defineConfig } from 'vitest/config';

export default defineConfig({
  // JSX de React 17+ (tsconfig usa "preserve" para Next): para probar componentes.
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'node',
  },
  resolve: {
    alias: {
      '@': new URL('./src', import.meta.url).pathname,
    },
  },
});
