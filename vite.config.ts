import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  build: {
    target: 'es2022',
    outDir: here('./dist'),
    emptyOutDir: true,
    lib: {
      entry: here('./src/main.ts'),
      formats: ['cjs'],
      fileName: () => 'main.js'
    },
    rollupOptions: {
      external: ['obsidian'],
      output: { exports: 'default', inlineDynamicImports: true }
    }
  }
});
