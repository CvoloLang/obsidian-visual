/** Locate the explicit CVIS fence at the cursor, including unfinished fences.
 * Other fenced blocks are opaque. Coordinates are UTF-16 editor positions. */
export function completionDocument(markdown: string, cursor: { line: number; ch: number }) {
  const lines = markdown.split(/\r?\n/);
  if (cursor.line < 0 || cursor.line >= lines.length || cursor.ch < 0 || cursor.ch > lines[cursor.line].length) return undefined;
  let fence: { marker: string; first: number; cvis: boolean } | undefined;
  for (let i = 0; i < lines.length; i++) {
    const match = /^\s*(\x60{3,}|~{3,})\s*(.*?)\s*$/.exec(lines[i]);
    if (fence) {
      const closes = match && !match[2] && match[1][0] === fence.marker[0] && match[1].length >= fence.marker.length;
      if (closes || i === lines.length - 1) {
        const end = closes ? i : i + 1;
        if (fence.cvis && cursor.line >= fence.first && cursor.line < end) {
          const source = lines.slice(fence.first, end).join('\n');
          if (source.length > 64000) return undefined;
          const prefix = /[A-Za-z_][A-Za-z_0-9]*$/.exec(lines[cursor.line].slice(0, cursor.ch))?.[0];
          if (!prefix) return undefined;
          return { source, firstLine: fence.first, prefix, position: { line: cursor.line - fence.first, character: cursor.ch } };
        }
        fence = undefined;
      }
    } else if (match) {
      fence = { marker: match[1], first: i + 1, cvis: /^diagram\s+(?:format=)?cvis$/i.test(match[2]) };
    }
  }
  return undefined;
}
