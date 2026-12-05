import { extractVisualBlocks, normalizeCodeBlock, type LinkedCodeBlock } from './visual-fences.ts';

export type Section = { text: string; lineStart: number; lineEnd: number };

/** Match rendered code to its actual authored fence. Ambiguous identical
 * blocks are deliberately left untouched rather than linked incorrectly. */
export function findLinkedCode(section: Section, rendered: string): LinkedCodeBlock | undefined {
  try {
    const source = normalizeCodeBlock(rendered);
    const matches = extractVisualBlocks(section.text).filter((block): block is LinkedCodeBlock =>
      block.kind === 'code' && block.line - 1 >= section.lineStart &&
      block.line - 1 <= section.lineEnd && block.source === source);
    if (matches.length === 1) return matches[0];
  } catch {
    // An incomplete or invalid fence elsewhere must not break note rendering.
  }
  return undefined;
}

/** Preserve the original code element for restoration on plugin unload.
 * Source lines are text nodes; authored Markdown is never executed as HTML. */
export function renderLinkedLines(pre: HTMLElement, code: HTMLElement, block: LinkedCodeBlock): () => void {
  const owner = pre.ownerDocument;
  const linked = owner.createElement('code');
  linked.className = code.className;
  linked.dataset.visualCodeBlock = block.id;
  for (const [index, text] of block.source.split('\n').entries()) {
    if (index) linked.append(owner.createTextNode('\n'));
    const line = owner.createElement('span');
    line.className = 'cvolo-visuals-code-line';
    line.dataset.visualCodeLine = String(index + 1);
    line.tabIndex = 0;
    line.textContent = text;
    linked.append(line);
  }
  code.replaceWith(linked);
  pre.classList.add('cvolo-visuals-linked-code');
  return () => {
    if (linked.parentElement === pre) linked.replaceWith(code);
    pre.classList.remove('cvolo-visuals-linked-code');
  };
}

/** Color existing line elements without replacing them, preserving inspection
 * selection, focus and source mapping during asynchronous highlighting. */
export function applyLinkedHighlights(pre: HTMLElement, tokens: import('@cvolo/visuals').CodeTokens) {
  const lines = Array.from(pre.querySelectorAll<HTMLElement>('[data-visual-code-line]'));
  if (lines.length !== tokens.length || lines.some((line, index) =>
    tokens[index].map(token => token.text).join('') !== line.textContent)) return;
  for (const [index, line] of lines.entries()) {
    const owner = line.ownerDocument;
    line.replaceChildren(...tokens[index].map(token => {
      const span = owner.createElement('span');
      span.className = 'cvolo-visuals-token';
      span.textContent = token.text;
      if (token.light) span.style.setProperty('--token-light', token.light);
      if (token.dark) span.style.setProperty('--token-dark', token.dark);
      return span;
    }));
  }
}
