import type { HighlighterCore } from 'shiki/core';
import type { CodeTokens } from '@cvolo/visuals';

export function inferLanguage(code: string, requested?: string) {
  const lang = requested?.trim().toLowerCase() ?? '';

  if (lang === 'cvolo' || lang === 'cvo' || lang === 'csharp' || lang === 'cs') return 'cvolo';
  if (lang === 'cvolo-layout' || lang === 'layout') return 'cvolo-layout';
  if (lang === 'cvolo-project' || lang === 'cvproj') return 'cvolo-project';
  if (lang === 'text' || lang === 'txt' || lang === 'plain') {
    if (/^Target:\s+/m.test(code) || /Offset\s+Size\s+Align\s+Field\s+Type/.test(code)) return 'cvolo-layout';
    return 'text';
  }
  if (lang === 'antlr') return 'text';
  if (['json', 'toml', 'xml', 'c', 'llvm', 'markdown', 'md', 'bash', 'sh', 'javascript', 'js', 'typescript', 'ts', 'diff', 'patch'].includes(lang)) {
    const aliases: Record<string, string> = { md: 'markdown', sh: 'bash', js: 'javascript', ts: 'typescript', patch: 'diff' };
    return aliases[lang] ?? lang;
  }

  if (/^\s*<\?xml|^\s*<[A-Za-z][^>]*>/m.test(code)) return 'xml';
  if (/^Target:\s+/m.test(code) || /Offset\s+Size\s+Align\s+Field\s+Type/.test(code)) return 'cvolo-layout';
  return 'cvolo';
}

/** Convert two Shiki token streams to portable dual-theme color spans. */
export function highlightTokens(highlighter: HighlighterCore, code: string, requestedLanguage: string): CodeTokens | undefined {
  const language = inferLanguage(code, requestedLanguage);
  if (language === 'text') return undefined;
  try {
    const light = highlighter.codeToTokensBase(code, { lang: language, theme: 'github-light' });
    const dark = highlighter.codeToTokensBase(code, { lang: language, theme: 'github-dark' });
    function colors(tokens: { content: string; color?: string }[] | undefined, line: string) {
      const entries = tokens ?? [];
      if (entries.map(token => token.content).join('') !== line) return undefined;
      return entries.flatMap(token => Array.from({ length: token.content.length }, () =>
        token.color && /^#[a-f0-9]{6}$/i.test(token.color) ? token.color : undefined));
    }
    const result: CodeTokens = [];
    for (const [index, line] of code.split('\n').entries()) {
      const lightColors = colors(light[index], line);
      const darkColors = colors(dark[index], line);
      if (!lightColors || !darkColors) return undefined;
      const tokens: CodeTokens[number] = [];
      for (let position = 0; position < line.length; position++) {
        const lightColor = lightColors[position];
        const darkColor = darkColors[position];
        const previous = tokens[tokens.length - 1];
        if (previous && previous.light === lightColor && previous.dark === darkColor) previous.text += line[position];
        else tokens.push({ text: line[position], light: lightColor, dark: darkColor });
      }
      result.push(tokens);
    }
    return result;
  } catch {
    return undefined;
  }
}

