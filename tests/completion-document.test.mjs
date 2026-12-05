import test from 'node:test';
import assert from 'node:assert/strict';
import { completionDocument } from '../src/completion-document.ts';

const tick = String.fromCharCode(96).repeat(3);

test('CVIS completion maps editor positions into the diagram source', () => {
  const markdown = ['Intro', tick + 'diagram cvis', 'diagram "A" {', '  node { tit', '  }', '}', tick].join('\r\n');
  assert.deepEqual(completionDocument(markdown, { line: 3, ch: 12 }), {
    source: 'diagram "A" {\n  node { tit\n  }\n}', firstLine: 2, prefix: 'tit', position: { line: 1, character: 12 }
  });
});

test('completion works in an unfinished explicit fence', () => {
  const markdown = '~~~diagram format=CVIS\nnode';
  assert.equal(completionDocument(markdown, { line: 1, ch: 4 })?.prefix, 'node');
});

test('completion ignores other formats, prose and nested Markdown examples', () => {
  for (const info of ['diagram', 'diagram json', 'diagram toml', 'csharp']) {
    assert.equal(completionDocument(tick + info + '\nnode\n' + tick, { line: 1, ch: 4 }), undefined);
  }
  const nested = [tick + '\x60markdown', tick + 'diagram cvis', 'node', tick, tick + '\x60'].join('\n');
  assert.equal(completionDocument(nested, { line: 2, ch: 4 }), undefined);
  assert.equal(completionDocument('node', { line: 0, ch: 4 }), undefined);
});
