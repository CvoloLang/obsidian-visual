import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultSettings, readSettings, validStyleFolder } from '../src/settings.ts';

test('valid settings survive loading and invalid settings use defaults', () => {
  const saved = { size: 'native', highlightCode: false, showEditButton: false, styleFolder: 'Visuals/My Styles' };
  assert.deepEqual(readSettings(saved), saved);
  assert.deepEqual(readSettings({ size: 'bad', highlightCode: 'false', showEditButton: null, styleFolder: '../secret' }), defaultSettings);
  assert.deepEqual(readSettings(null), defaultSettings);
  assert.notEqual(readSettings(null), defaultSettings);
});

test('style library folders cannot escape the visible vault', () => {
  for (const path of ['', 'Visuals', 'Visuals/My Styles', 'Схемы/Стили']) assert.equal(validStyleFolder(path), true, path);
  for (const path of ['/abs', 'C:/abs', '../private', 'a/../b', 'a/./b', '.obsidian', 'a//b', 'a/', ' a', 'a\\b', 'a\u0000b']) {
    assert.equal(validStyleFolder(path), false, path);
  }
});
