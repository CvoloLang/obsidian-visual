import test from 'node:test';
import assert from 'node:assert/strict';
import { findDiagramLine } from '../src/source-edit.ts';

const source = '{"body":{"kind":"node","title":"Cell"}}';
const fence = ['```diagram', source, '```'].join('\n');
const duplicate = fence + '\n\n' + fence;

test('finds only the matching authored fence', () => {
  assert.equal(findDiagramLine('Intro\n' + fence, source, 'json'), 1);
  assert.equal(findDiagramLine(fence, source, 'toml'), undefined);
  assert.equal(findDiagramLine(fence, '{"different":true}', 'json'), undefined);
});

test('requires a current section hint to distinguish identical blocks', () => {
  assert.equal(findDiagramLine(duplicate, source, 'json'), undefined);
  assert.equal(findDiagramLine(duplicate, source, 'json', { text: duplicate, lineStart: 4, lineEnd: 6 }), 4);
  assert.equal(findDiagramLine('Intro\n' + duplicate, source, 'json', { text: duplicate, lineStart: 4, lineEnd: 6 }), undefined);
});

test('locates a uniquely matching moved block despite stale metadata', () => {
  assert.equal(findDiagramLine('Intro\n' + fence, source, 'json', { text: fence, lineStart: 0, lineEnd: 2 }), 1);
});

test('leading blank lines invalidate duplicate-block section hints', () => {
  assert.equal(findDiagramLine('\n' + duplicate, source, 'json',
    { text: duplicate, lineStart: 0, lineEnd: 2 }), undefined);
});

test('CVIS source editing locates the original fence', () => {
  const source = 'diagram "Counter" { node "Value"; }';
  const fence = '\x60\x60\x60';
  const note = ['Heading', '', fence + 'diagram cvis', source, fence].join('\n');
  assert.equal(findDiagramLine(note, source, 'cvis'),2);
  assert.equal(findDiagramLine(note, source, 'json'),undefined);
});
