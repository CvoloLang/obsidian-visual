import { diagramFenceFormat, type DiagramFormat } from './diagram-formats.ts';

export type DiagramBlock = { kind: 'diagram'; source: string; line: number; format: DiagramFormat };
export type LinkedCodeBlock = { kind: 'code'; source: string; line: number; id: string; language: string };
export type VisualBlock = DiagramBlock | LinkedCodeBlock;

/** Normalize code line numbers exactly as Book does. Diagram documents retain
 * their authored whitespace, including multiline TOML strings. */
export function normalizeCodeBlock(code: string): string {
  const lines = code.replace(/\r\n/g, '\n').split('\n');
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines.at(-1)?.trim()) lines.pop();
  const nonEmpty = lines.filter(line => line.trim());
  const commonIndent = nonEmpty.length
    ? Math.min(...nonEmpty.map(line => line.match(/^[ \t]*/)?.[0].replace(/\t/g, '    ').length ?? 0))
    : 0;
  if (!commonIndent) return lines.join('\n');
  return lines.map(line => {
    if (!line.trim()) return '';
    let remaining = commonIndent;
    let index = 0;
    while (index < line.length && remaining > 0) {
      if (line[index] === '\t') remaining -= 4;
      else if (line[index] === ' ') remaining -= 1;
      else break;
      index++;
    }
    return line.slice(index);
  }).join('\n');
}

/** Extract the diagram and explicitly linked code fences in article order.
 * Other fences (including Markdown examples) are opaque. */
export function extractVisualBlocks(markdown: string): VisualBlock[] {
  const blocks: VisualBlock[] = [];
  const linkedIds = new Set<string>();
  let fence: { marker: string; line: number; format?: DiagramFormat; id?: string; language: string; body: string[] } | undefined;
  for (const [index, line] of markdown.replace(/\r\n/g, '\n').split('\n').entries()) {
    if (fence) {
      const close = line.match(/^\s*(\x60{3,}|~{3,})\s*$/);
      if (close && close[1][0] === fence.marker[0] && close[1].length >= fence.marker.length) {
        if (fence.format) blocks.push({ kind: 'diagram', line: fence.line, source: fence.body.join('\n'), format: fence.format });
        else if (fence.id) blocks.push({ kind: 'code', line: fence.line, source: normalizeCodeBlock(fence.body.join('\n')), id: fence.id, language: fence.language });
        fence = undefined;
      } else if (fence.format || fence.id) fence.body.push(line);
      continue;
    }
    const open = line.match(/^\s*(\x60{3,}|~{3,})\s*(.*?)\s*$/);
    if (!open) continue;
    const format = diagramFenceFormat(open[2]);
    const language = open[2].match(/^([^\s{]+)/)?.[1] ?? 'text';
    const attribute = open[2].match(/\bvisual-id\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+))/i);
    const id = attribute ? attribute[1] ?? attribute[2] ?? attribute[3] : undefined;
    if (id !== undefined) {
      if (format || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(id) || linkedIds.has(id)) {
        throw new Error('Invalid or duplicate visual-id at line ' + (index + 1));
      }
      linkedIds.add(id);
    }
    fence = { marker: open[1], line: index + 1, format, id, language, body: [] };
  }
  if (fence?.format || fence?.id) throw new Error('Unclosed visual fence at line ' + fence.line);
  return blocks;
}
