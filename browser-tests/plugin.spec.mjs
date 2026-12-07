import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const dist = name => fileURLToPath(new URL('../dist/' + name, import.meta.url));

test.beforeEach(async ({ page }) => {
  await page.route('https://obsidian.test/', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body></body></html>' }));
  await page.goto('https://obsidian.test/');
  await page.setContent('<main class="markdown-preview-view" id="one"><div id="a"></div><div id="b"></div><pre id="code"><code>val n = 2;\n</code></pre></main><main class="markdown-preview-view" id="two"><div id="c"></div></main>');
  await page.addStyleTag({ path: dist('styles.css') });
  await page.evaluate(() => {
    window.module = { exports: {} };
    window.exports = window.module.exports;
    window.children = new Map();
    const TFile = class { constructor(path, content) { this.path = path; this.content = content; this.stat = { size: content.length }; } };
    window.styleFiles = new Map();
    window.TFile = TFile;
    window.require = name => {
      if (name !== 'obsidian') throw new Error('Unexpected dependency ' + name);
      return {
        getLanguage: () => 'en',
        Notice: class { constructor(message) { window.notice = message; } },
        normalizePath: path => path,
        TFile,
        PluginSettingTab: class { constructor(app, plugin) { this.app = app; this.plugin = plugin; } },
        EditorSuggest: class { constructor(app) { this.app = app; } close() {} },
        Plugin: class {
          async loadData() { return window.savedSettings; }
          addSettingTab(tab) { this.settingTab = tab; }
          registerEditorSuggest(suggest) { this.suggest = suggest; }
          registerMarkdownCodeBlockProcessor(language, callback) { this.render = callback; }
          registerMarkdownPostProcessor(callback) { this.postprocess = callback; }
        },
        MarkdownRenderChild: class {
          constructor(el) { this.containerEl = el; }
        }
      };
    };
    HTMLElement.prototype.createDiv = function (options) {
      const div = document.createElement('div');
      div.className = options.cls;
      this.append(div);
      return div;
    };
  });
  await page.addScriptTag({ path: dist('main.js') });
  await page.evaluate(async () => {
    window.plugin = new window.module.exports();
    window.libraryReads = [];
    window.plugin.app = { workspace: { getLeavesOfType: () => window.leaves ?? [] }, vault: {
      getAbstractFileByPath: path => window.styleFiles.get(path),
      cachedRead: async file => { window.libraryReads.push(file.path); return file.content; }
    } };
    await window.plugin.onload();
    window.renderBlock = (id, source, opening = '```diagram', path = 'note.md', section) => {
      const el = document.getElementById(id);
      const context = {
        sourcePath: path,
        getSectionInfo: () => section ?? ({ text: opening, lineStart: 0, lineEnd: 0 }),
        addChild: child => { window.children.set(id, child); child.onload(); }
      };
      window.plugin.render(source, el, context);
    };
  });
});

test('shared state crosses blocks within one preview but not another', async ({ page }) => {
  const source = JSON.stringify({
    title: 'Shared counter',
    controls: [{ kind: 'number', id: 'n', label: 'Count', min: 0, max: 10, default: 2 }],
    shared: { scope: 'counter', controls: ['n'] },
    body: { kind: 'node', id: 'cell', title: 'Cell', inspector: { source: { block: 'sample', from: 1 } } }
  });
  await page.evaluate(source => {
    for (const id of ['a','b','c']) window.renderBlock(id, source);
    const pre = document.getElementById('code');
    window.plugin.postprocess(pre, {
      getSectionInfo: () => ({ text: '```cvolo visual-id=sample\nval n = 2;\n```', lineStart: 0, lineEnd: 2 }),
      addChild: child => { window.children.set('code', child); child.onload(); }
    });
  }, source);
  await expect(page.locator('#a svg[role="group"]')).toHaveCount(1);
  await expect(page.locator('#b [data-diagram-control="n"]')).toHaveValue('2');
  await page.locator('#a [data-diagram-number-step="1"]').click();
  await expect(page.locator('#a [data-diagram-control="n"]')).toHaveValue('3');
  await expect(page.locator('#b [data-diagram-control="n"]')).toHaveValue('3');
  await expect(page.locator('#c [data-diagram-control="n"]')).toHaveValue('2');
  await page.locator('#a [data-visual-inspect]').click();
  await expect(page.locator('#code [data-visual-code-line="1"]')).toHaveAttribute('data-visual-code-selected', '');
  await page.evaluate(() => {
    window.children.get('a').onunload();
    window.children.get('code').onunload();
  });
  await expect(page.locator('#code code')).toHaveText('val n = 2;');
  await expect(page.locator('#code [data-visual-code-line]')).toHaveCount(0);
  await page.locator('#b [data-diagram-number-step="1"]').click();
  await expect(page.locator('#b [data-diagram-control="n"]')).toHaveValue('4');
});

test('malformed diagrams display an error without disabling other blocks', async ({ page }) => {
  await page.evaluate(() => {
    window.renderBlock('a', '{invalid json');
    window.renderBlock('b', 'title = "Memory"\n[body]\nkind = "node"\ntitle = "Cell"', '```diagram toml');
  });
  await expect(page.locator('#a [role="alert"]')).toBeVisible();
  await expect(page.locator('#b svg[role="group"]')).toBeVisible();
});

test('highlights embedded and linked code offline and switches token colors with the theme', async ({ page }) => {
  const requests = [];
  await page.route('**/*', route => { requests.push(route.request().url()); return route.abort(); });
  await page.evaluate(() => {
    window.renderBlock('a', JSON.stringify({
      title: 'Code', body: { kind: 'code', language: 'cvolo', code: 'val n = 2;' }
    }));
    const pre = document.getElementById('code');
    window.plugin.postprocess(pre, {
      getSectionInfo: () => ({ text: '```cvolo visual-id=sample\nval n = 2;\n```', lineStart: 0, lineEnd: 2 }),
      addChild: child => { window.children.set('code', child); child.onload(); }
    });
  });
  await expect(page.locator('#a svg .book-code-token').first()).toBeVisible();
  const token = page.locator('#code .cvolo-visuals-token').first();
  await expect(token).toBeVisible();
  const light = await token.evaluate(el => getComputedStyle(el).color);
  await page.evaluate(() => document.body.classList.add('theme-dark'));
  await expect.poll(() => token.evaluate(el => getComputedStyle(el).color)).not.toBe(light);
  await expect(page.locator('#code code')).toHaveText('val n = 2;');
  expect(requests).toEqual([]);
});

test('unloading a pending diagram prevents late DOM insertion', async ({ page }) => {
  await page.evaluate(() => {
    window.renderBlock('a', JSON.stringify({ body: { kind: 'code', language: 'cvolo', code: 'val n = 2;' } }));
    window.children.get('a').onunload();
    window.renderBlock('b', JSON.stringify({ body: { kind: 'code', language: 'cvolo', code: 'val n = 2;' } }));
  });
  await expect(page.locator('#b svg .book-code-token').first()).toBeVisible();
  await expect(page.locator('#a figure')).toHaveCount(0);
});

test('Live Preview shares state and edits only the owning editor', async ({ page }) => {
  const source = JSON.stringify({ title: 'Live', controls: [
    { kind: 'number', id: 'n', label: 'Count', min: 0, max: 10, default: 2 }
  ], shared: { scope: 'live', controls: ['n'] }, body: { kind: 'node', title: 'Cell' } });
  await page.evaluate(source => {
    const pane = document.getElementById('one');
    pane.className = 'markdown-source-view is-live-preview';
    const content = document.createElement('div');
    content.className = 'cm-content';
    content.append(...pane.childNodes);
    pane.append(content);
    const opening = '```diagram';
    const text = ['Intro', opening, source, '```', '', opening, source, '```'].join('\n');
    const editor = { getValue: () => text, getLine: line => text.split('\n')[line],
      setCursor: cursor => { window.cursor = cursor; }, scrollIntoView: () => {}, focus: () => {} };
    window.leaves = [
      { view: { containerEl: document.getElementById('two'), file: { path: 'note.md' }, getMode: () => 'source',
        editor: { setCursor: () => { throw new Error('Wrong pane'); } } } },
      { view: { containerEl: pane, file: { path: 'note.md' }, getMode: () => 'source', editor } }
    ];
    window.renderBlock('a', source, opening, 'note.md', { text, lineStart: 1, lineEnd: 3 });
    window.renderBlock('b', source, opening, 'note.md', { text, lineStart: 5, lineEnd: 7 });
    window.renderBlock('c', source);
  }, source);
  await expect(page.locator('#a svg[role="group"]')).toBeVisible();
  await expect(page.locator('#b svg[role="group"]')).toBeVisible();
  await page.locator('#a [data-diagram-number-step="1"]').click();
  await expect(page.locator('#b [data-diagram-control="n"]')).toHaveValue('3');
  await expect(page.locator('#c [data-diagram-control="n"]')).toHaveValue('2');
  await page.locator('#b .cvolo-visuals-edit').click();
  expect(await page.evaluate(() => window.cursor)).toEqual({ line: 5, ch: 10 });
  await expect(page.locator('#c .cvolo-visuals-edit')).not.toBeVisible();
});

test('render children inserted after loading join the Live Preview runtime', async ({ page }) => {
  const source = JSON.stringify({ controls: [
    { kind: 'number', id: 'n', label: 'Count', min: 0, max: 10, default: 2 }
  ], shared: { scope: 'live', controls: ['n'] }, body: { kind: 'node', title: 'Cell' } });
  await page.evaluate(source => {
    const pane = document.getElementById('one');
    pane.className = 'markdown-source-view is-live-preview';
    const content = document.createElement('div');
    content.className = 'cm-content';
    content.append(...pane.childNodes);
    pane.append(content);
    const detached = document.getElementById('b');
    detached.remove();
    window.renderBlock('a', source);
    window.plugin.render(source, detached, { sourcePath: 'note.md', getSectionInfo: () => null,
      addChild: child => { window.children.set('b', child); child.onload(); } });
    window.detached = detached;
    window.attach = () => content.append(detached);
  }, source);
  await expect(page.locator('#a svg[role="group"]')).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(window.detached.querySelector('figure')))).toBe(true);
  await page.evaluate(() => window.attach());
  await expect(page.locator('#b svg[role="group"]')).toBeVisible();
  await page.locator('#a [data-diagram-number-step="1"]').click();
  await expect(page.locator('#b [data-diagram-control="n"]')).toHaveValue('3');
});

test('settings select display mode and disable highlighting for new blocks', async ({ page }) => {
  await page.evaluate(() => {
    window.plugin.settings.size = 'native';
    window.plugin.settings.highlightCode = false;
    window.plugin.settings.showEditButton = false;
    document.getElementById('one').className = 'markdown-source-view is-live-preview';
    window.renderBlock('a', JSON.stringify({ body: { kind: 'code', language: 'cvolo', code: 'val n = 2;' } }));
  });
  await expect(page.locator('#a figure')).toHaveAttribute('data-diagram-size-mode', 'native');
  await expect(page.locator('#a .book-diagram-scroll > svg')).toBeVisible();
  await expect(page.locator('#a .book-code-token')).toHaveCount(0);
  await expect(page.locator('#a .cvolo-visuals-edit')).toHaveCount(0);
  expect(await page.evaluate(() => window.plugin.settingTab.getSettingDefinitions().map(def => def.control.key)))
    .toEqual(['size', 'highlightCode', 'showEditButton', 'styleFolder']);
});

test('custom library is read only from the selected folder and unsafe names are rejected', async ({ page }) => {
  await page.evaluate(() => {
    window.plugin.settings.styleFolder = 'Visuals/Styles';
    const path = 'Visuals/Styles/custom.toml';
    window.styleFiles.set(path, new window.TFile(path, '[styles.cell]\nfill = "#123456"'));
    const body = { kind: 'node', title: 'Cell', styleRef: 'cell' };
    window.renderBlock('a', JSON.stringify({ styleLibrary: 'custom', body }));
    window.renderBlock('b', JSON.stringify({ styleLibrary: '../custom', body }));
  });
  await expect(page.locator('#a svg [fill="#123456"]')).toHaveCount(1);
  await expect(page.locator('#b [role="alert"]')).toContainText('invalid style name');
  expect(await page.evaluate(() => window.libraryReads)).toEqual(['Visuals/Styles/custom.toml']);
});

test('CVIS renders offline, preserves the source and isolates compiler errors', async ({ page }) => {
  const requests = [];
  await page.route('**/*', route => { requests.push(route.request().url()); return route.abort(); });
  const source = 'diagram "Counter" { slider count = 1 in 0..5; action next "Next" when count < 5 { count += 1; } metric { code = formatNumber(count); } }';
  await page.evaluate(source => {
    window.renderBlock('a',source,'\x60\x60\x60diagram cvis');
    window.renderBlock('b','diagram "Broken" { node { title = missing; } }','\x60\x60\x60diagram cvis');
    window.renderBlock('c',source);
  },source);
  await expect(page.locator('#a svg[role="group"]')).toBeVisible();
  await expect(page.locator('#b [role="alert"]')).toContainText('Unknown variable missing');
  await expect(page.locator('#c svg[role="group"]')).toBeVisible();
  await page.locator('#a [data-diagram-action="next"]').click();
  await expect(page.locator('#a [data-diagram-control="count"]')).toHaveValue('2');
  await expect(page.locator('#c [data-diagram-control="count"]')).toHaveValue('1');
  await expect(page.locator('#a [data-diagram-markdown]')).toHaveText('\x60\x60\x60diagram cvis\n' + source + '\n\x60\x60\x60');
  expect(requests).toEqual([]);
});

test('native CVIS suggestions use the local language server and replace the current prefix', async ({ page }) => {
  const errors = [];
  page.on('console', message => { if (message.type() === 'warning' || message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', error => errors.push(error.message));
  const result = await page.evaluate(async () => {
    const tick = String.fromCharCode(96).repeat(3);
    let text = [tick + 'diagram cvis', 'diagram "Test" {', '  node { tit', '  }', '}', tick].join('\n');
    const cursor = { line: 2, ch: 12 };
    const editor = {
      getValue: () => text,
      getLine: line => text.split('\n')[line],
      getCursor: () => cursor,
      replaceRange: (replacement, from, to) => {
        const lines = text.split('\n');
        lines[from.line] = lines[from.line].slice(0, from.ch) + replacement + lines[to.line].slice(to.ch);
        text = lines.join('\n');
      }
    };
    const suggest = window.plugin.suggest;
    const trigger = suggest.onTrigger(cursor, editor, null);
    const items = await suggest.getSuggestions({ ...trigger, editor, file: null });
    const title = items.find(item => item.item.label === 'title');
    if (title) suggest.selectSuggestion(title);
    suggest.dispose();
    return { labels: items.map(item => item.item.label), text };
  });
  expect(result.labels, errors.join('\n')).toContain('title');
  expect(result.text).toContain('  node { title');
});

test('CVIS shared numeric controls preserve fractional steps across blocks', async ({ page }) => {
  const source = `diagram "Shared counter"
{
    control count "Count": number
    {
        min = 0;
        max = 10;
        step = 0.5;
        default = 2;
    }

    shared = { scope = "fractional-counter"; controls = ["count"]; };
    metric { code = formatNumber(count); }
}`;
  await page.evaluate(source => {
    for (const id of ['a', 'b', 'c']) window.renderBlock(id, source, '\x60\x60\x60diagram cvis');
  }, source);
  await expect(page.locator('#a svg[role="group"]')).toBeVisible();
  await expect(page.locator('#b [data-diagram-control="count"]')).toHaveValue('2');
  await page.locator('#a [data-diagram-number-step="1"]').click();
  await expect(page.locator('#a [data-diagram-control="count"]')).toHaveValue('2.5');
  await expect(page.locator('#b [data-diagram-control="count"]')).toHaveValue('2.5');
  await expect(page.locator('#c [data-diagram-control="count"]')).toHaveValue('2');
});
