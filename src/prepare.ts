import { diagramFenceFormat, normalizeDiagramDocument, parseDiagramDocument, type DiagramFormat } from './diagram-formats.ts';
import { mergeStyleLibrary, styleName } from '@cvolo/visuals';

export type StyleLibraries = Record<string, string>;

/** Prefer the authored fence format; Live Preview may not expose section metadata. */
export function resolveFormat(source: string, openingLine?: string): DiagramFormat {
  const inferred = source.trimStart().startsWith('{') ? 'json' : /^(?:\s|\/\/[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/)*diagram\s+"/.test(source) ? 'cvis' : 'toml';
  const info = openingLine?.match(/^[\s>]*(?:`{3,}|~{3,})\s*(.*?)\s*$/)?.[1];
  if (info && /^diagram(?:\s|$)/i.test(info)) {
    if (info.trim().toLowerCase() !== 'diagram') return diagramFenceFormat(info)!;
    // Some Obsidian views omit the fence arguments from section information.
    return inferred;
  }
  return inferred;
}

/** Validate the name before any host file lookup. Extensionless references
 * prefer TOML, as in the Book. */
export function styleLibraryCandidates(reference: unknown): string[] {
  if (typeof reference !== 'string') throw new Error('Diagram: invalid style library name');
  const match = /^(.*)\.(json|toml)$/.exec(reference);
  const name = styleName(match ? match[1] : reference, 'styleLibrary');
  return (match ? [match[2]] : ['toml', 'json']).map(extension => name + '.' + extension);
}

function mergeLibrary(normalized: string, key: string, input: string): string {
  if (input.length > 32000) throw new Error('Diagram: style library exceeds 32,000 characters');
  const library = parseDiagramDocument(input, key.endsWith('.json') ? 'json' : 'toml');
  if (Object.keys(library).length !== 1 || !Object.hasOwn(library, 'styles')) {
    throw new Error('Diagram: style library requires a styles table');
  }
  return mergeStyleLibrary(normalized, library.styles);
}

/** Resolve bundled declarative libraries without host I/O. */
export function prepareDiagram(source: string, format: DiagramFormat, libraries: StyleLibraries): string {
  const normalized = normalizeDiagramDocument(source, format);
  const document = JSON.parse(normalized);
  if (document.styleLibrary === undefined) return normalized;
  for (const key of styleLibraryCandidates(document.styleLibrary)) {
    if (Object.hasOwn(libraries, key)) return mergeLibrary(normalized, key, libraries[key]);
  }
  throw new Error('Diagram: missing style library ' + document.styleLibrary);
}

/** A custom file overrides a bundled library with the same filename.
 * Resolve only the requested candidates; never enumerate the vault. */
export async function prepareVaultDiagram(source: string, format: DiagramFormat, libraries: StyleLibraries,
  readCustom: (key: string) => Promise<string | undefined>): Promise<string> {
  const normalized = normalizeDiagramDocument(source, format);
  const document = JSON.parse(normalized);
  if (document.styleLibrary === undefined) return normalized;
  for (const key of styleLibraryCandidates(document.styleLibrary)) {
    const custom = await readCustom(key);
    if (custom !== undefined) return mergeLibrary(normalized, key, custom);
    if (Object.hasOwn(libraries, key)) return mergeLibrary(normalized, key, libraries[key]);
  }
  throw new Error('Diagram: missing style library ' + document.styleLibrary);
}
