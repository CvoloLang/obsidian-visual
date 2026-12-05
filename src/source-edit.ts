import { extractVisualBlocks } from './visual-fences.ts';
import type { DiagramFormat } from './diagram-formats.ts';
import type { App, Editor, MarkdownView } from 'obsidian';

/** Use current editor text, never an old line number alone. An ambiguous
 * match without unchanged section metadata must not move to another block. */
export function findDiagramLine(markdown: string, source: string, format: DiagramFormat,
  hint?: { text: string; lineStart: number; lineEnd: number }): number | undefined {
  const normalize = (value: string) => value.replace(/\r\n?/g, '\n');
  try {
    const matches = extractVisualBlocks(markdown).filter(block =>
      block.kind === 'diagram' && block.format === format && normalize(block.source).trim() === normalize(source).trim());
    if (hint && normalize(hint.text) === normalize(markdown)) {
      const inSection = matches.filter(block => block.line - 1 >= hint.lineStart && block.line - 1 <= hint.lineEnd);
      if (inSection.length === 1) return inSection[0].line - 1;
    }
    return matches.length === 1 ? matches[0].line - 1 : undefined;
  } catch {
    return undefined;
  }
}

/** Resolve the owning pane at click time; the active pane may be unrelated. */
export function editDiagram(app: App, container: HTMLElement, path: string, source: string,
  format: DiagramFormat, hint?: { text: string; lineStart: number; lineEnd: number }): boolean {
  const view = app.workspace.getLeavesOfType('markdown').map(leaf => leaf.view as MarkdownView)
    .find(view => view.containerEl.contains(container) && view.file?.path === path && view.getMode() === 'source');
  if (!view) return false;
  const editor: Editor = view.editor;
  const line = findDiagramLine(editor.getValue(), source, format, hint);
  if (line === undefined) return false;
  const cursor = { line, ch: editor.getLine(line).length };
  editor.setCursor(cursor);
  editor.scrollIntoView({ from: cursor, to: cursor }, true);
  editor.focus();
  return true;
}
