import { compileVisuals } from '@cvolo/cvis';
import { parse } from 'smol-toml';

export type DiagramFormat = 'json' | 'toml' | 'cvis';

/** Select a format explicitly. The original diagram fence is JSON by default. */
export function diagramFenceFormat(info: string): DiagramFormat | undefined {
  const parts = info.trim().split(/\s+/);
  if (parts[0].toLowerCase() !== 'diagram') return undefined;
  if (parts.length === 1) return 'json';
  const match = /^(?:format=)?(json|toml|cvis)$/i.exec(parts[1]);
  if (parts.length !== 2 || !match) throw new Error('Diagram: expected diagram, diagram json, diagram toml or diagram cvis');
  return match[1].toLowerCase() as DiagramFormat;
}

export function diagramFileFormat(filename: string): DiagramFormat | undefined {
  if (/\.json$/i.test(filename)) return 'json';
  if (/\.toml$/i.test(filename)) return 'toml';
  if (/\.cvis$/i.test(filename)) return 'cvis';
  return undefined;
}

/** Accept only values which can be represented faithfully in the JSON model.
 * TOML dates, non-finite numbers and unsafe integer values are not diagram data. */
function assertPortable(value: unknown, location: string, depth: number, budget: { remaining: number }): void {
  if (--budget.remaining < 0 || depth > 40) throw new Error('Diagram: document is too complex');
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number' && Number.isFinite(value) &&
      (!Number.isInteger(value) || Number.isSafeInteger(value))) return;
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertPortable(item, location + '[' + index + ']', depth + 1, budget));
    return;
  }
  if (value && typeof value === 'object' &&
      (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)) {
    for (const [key, child] of Object.entries(value)) {
      if (['__proto__', 'constructor', 'prototype'].includes(key)) throw new Error('Diagram: reserved property at ' + location + '.' + key);
      assertPortable(child, location + '.' + key, depth + 1, budget);
    }
    return;
  }
  throw new Error('Diagram: non-JSON value at ' + location);
}

export function parseDiagramDocument(source: string, format: DiagramFormat = 'json'): Record<string, unknown> {
  if (source.length > 64000) throw new Error('Diagram: source exceeds 64,000 characters');
  const document: unknown = format === 'toml'
    ? parse(source, { integersAsBigInt: 'asNeeded', unsafeKeyBehaviour: 'throw', maxDepth: 40 })
    : format === 'cvis' ? compileVisuals(source) : JSON.parse(source);
  if (!document || typeof document !== 'object' || Array.isArray(document)) throw new Error('Diagram: expected a document object');
  assertPortable(document, 'root', 0, { remaining: 16000 });
  return document as Record<string, unknown>;
}

export function normalizeDiagramDocument(source: string, format: DiagramFormat = 'json'): string {
  return JSON.stringify(parseDiagramDocument(source, format));
}
