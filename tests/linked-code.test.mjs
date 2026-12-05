import test from 'node:test';
import assert from 'node:assert/strict';
import { findLinkedCode } from '../src/linked-code.ts';

const markdown = [
  'Intro',
  '```cvolo visual-id=source',
  '    val n = 2;',
  '```',
  '```cvolo',
  'val n = 3;',
  '```',
  '```cvolo visual-id=second',
  'val n = 2;',
  '```'
].join('\n');

test('links the authored fence in the rendered section', () => {
  const result = findLinkedCode({ text: markdown, lineStart: 1, lineEnd: 3 }, 'val n = 2;\n');
  assert.equal(result?.id, 'source');
  assert.equal(result?.source, 'val n = 2;');
  assert.equal(findLinkedCode({ text: markdown, lineStart: 7, lineEnd: 9 }, 'val n = 2;')?.id, 'second');
});

test('does not link ambiguous or unrelated code', () => {
  assert.equal(findLinkedCode({ text: markdown, lineStart: 0, lineEnd: 9 }, 'val n = 2;'), undefined);
  assert.equal(findLinkedCode({ text: markdown, lineStart: 4, lineEnd: 6 }, 'val n = 3;'), undefined);
  assert.equal(findLinkedCode({ text: markdown, lineStart: 1, lineEnd: 3 }, 'different'), undefined);
});

test('invalid markdown does not break other postprocessing', () => {
  assert.equal(findLinkedCode({ text: '```cvolo visual-id=bad!', lineStart: 0, lineEnd: 1 }, 'x'), undefined);
});
