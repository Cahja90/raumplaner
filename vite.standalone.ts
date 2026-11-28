import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  resolve: {
    alias: {
      'virtual:pwa-register': path.resolve(root, 'src/pwa-stub.ts'),
    },
  },
  build: {
    outDir: 'standalone',
    sourcemap: false,
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
    target: 'es2022',
    emptyOutDir: true,
  },
});
