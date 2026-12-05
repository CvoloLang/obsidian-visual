import { createHighlighterCore, type HighlighterCore } from 'shiki/core';
import { createOnigurumaEngine } from 'shiki/engine/oniguruma';
import { highlightTokens, inferLanguage } from './highlight-tokens.ts';
import type { CodeTokens } from '@cvolo/visuals';
import cvoloGrammar from './grammars/cvolo.tmLanguage.json';
import layoutGrammar from './grammars/cvolo-layout.tmLanguage.json';
import projectGrammar from './grammars/cvolo-project.tmLanguage.json';

/** Lazily initialize one offline engine per plugin instance. All grammars,
 * themes and the inlined WASM are bundled into main.js by Vite. */
export class OfflineHighlighter {
  private pending?: Promise<HighlighterCore>;
  private disposed = false;

  async highlight(code: string, language: string): Promise<CodeTokens | undefined> {
    if (this.disposed || code.length > 32000 || inferLanguage(code, language) === 'text') return undefined;
    try {
      this.pending ??= createHighlighterCore({
        themes: [import('@shikijs/themes/github-light'), import('@shikijs/themes/github-dark')],
        langs: [
          { ...cvoloGrammar, name: 'cvolo', aliases: ['cvo'] } as any,
          { ...layoutGrammar, name: 'cvolo-layout', aliases: ['layout'] } as any,
          { ...projectGrammar, name: 'cvolo-project', aliases: ['cvproj'] } as any,
          import('@shikijs/langs/json'), import('@shikijs/langs/toml'),
          import('@shikijs/langs/xml'), import('@shikijs/langs/c'),
          import('@shikijs/langs/llvm'), import('@shikijs/langs/markdown'),
          import('@shikijs/langs/bash'), import('@shikijs/langs/javascript'),
          import('@shikijs/langs/typescript'), import('@shikijs/langs/diff')
        ],
        engine: createOnigurumaEngine(import('shiki/wasm'))
      });
      const highlighter = await this.pending;
      if (this.disposed) return undefined;
      return highlightTokens(highlighter, code, language);
    } catch {
      return undefined;
    }
  }

  dispose() {
    this.disposed = true;
    void this.pending?.then(highlighter => highlighter.dispose(), () => {});
  }
}
