import { build } from 'vite';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const here = (path) => new URL(path, import.meta.url);
await build({ configFile: fileURLToPath(here('./vite.config.ts')) });
await copyFile(here('./manifest.json'), here('./dist/manifest.json'));
const css = await readFile(new URL(import.meta.resolve('@cvolo/visuals/styles.css')), 'utf8');
await writeFile(here('./dist/styles.css'), css.replaceAll('.dark .book-diagram', '.theme-dark .book-diagram') + '\n' +
  '.cvolo-visuals { min-width: 0; max-width: 100%; }\n' +
  '.cvolo-visuals .book-diagram { margin-block: 0.6em; }\n' +
  '.cvolo-visuals .book-diagram button { height: auto; }\n' +
  '.cvolo-visuals-linked-code .cvolo-visuals-code-line { display: inline-block; min-width: 100%; white-space: pre; }\n' +
  '.cvolo-visuals-token { color: var(--token-light, inherit); }\n' +
  '.theme-dark .cvolo-visuals-token { color: var(--token-dark, inherit); }\n' +
  '.cvolo-visuals-edit { display: none; }\n' +
  '.markdown-source-view.is-live-preview .cvolo-visuals-edit { display: block; margin-inline-start: auto; }\n' +
  '.cvolo-visuals-error { color: var(--text-error); white-space: pre-wrap; }\n');
