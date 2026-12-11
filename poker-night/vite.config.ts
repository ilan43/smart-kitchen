import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  base: './',
  plugins: [preact()],
  build: { target: 'es2020', cssCodeSplit: false, assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  test: { environment: 'node' },
} as any);
