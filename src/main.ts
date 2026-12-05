import { MarkdownRenderChild, Plugin, getLanguage, Notice, type App, type MarkdownPostProcessorContext } from 'obsidian';
import { OfflineHighlighter } from './highlighter.ts';
import { prepareCodeHighlights, renderDiagramFigure } from '@cvolo/visuals';
import { NoteRuntimes } from './runtime.ts';
import { findLinkedCode, renderLinkedLines, applyLinkedHighlights } from './linked-code.ts';
import type { DiagramFormat } from './diagram-formats.ts';
import { editDiagram } from './source-edit.ts';
import { prepareVaultDiagram, resolveFormat } from './prepare.ts';
import { readVaultLibrary } from './vault-styles.ts';
import { defaultSettings, readSettings, type VisualSettings } from './settings.ts';
import { VisualSettingsTab } from './settings-tab.ts';
import { CvisSuggest } from './cvis-suggest.ts';

const modules = import.meta.glob<string>('../config/visuals/*.{toml,json}', {
  eager: true, query: '?raw', import: 'default'
});
const libraries = Object.fromEntries(Object.entries(modules).map(([path, source]) => [
  path.slice(path.lastIndexOf('/') + 1), source
]));
let nextId = 0;

/** Each rendered block owns its listeners, animations and temporary DOM. */
class DiagramChild extends MarkdownRenderChild {
  private dispose?: () => void;
  private generation = 0;

  constructor(container: HTMLElement, private readonly source: string,
    private readonly openingLine: string | undefined, private readonly runtimes: NoteRuntimes, private readonly highlighter: OfflineHighlighter,
    private readonly app: App, private readonly path: string, private readonly section: ReturnType<MarkdownPostProcessorContext['getSectionInfo']>, private readonly settings: VisualSettings) {
    super(container);
  }

  onload() {
    const generation = ++this.generation;
    void this.render(generation);
  }

  private async render(generation: number) {
    this.containerEl.replaceChildren();
    this.containerEl.classList.add('cvolo-visuals');
    try {
      const format = resolveFormat(this.source, this.openingLine);
      const normalized = await prepareVaultDiagram(this.source, format, libraries,
        key => readVaultLibrary(this.app.vault, this.settings.styleFolder, key));
      const prepared = this.settings.highlightCode
        ? await prepareCodeHighlights(normalized, (code, language) => this.highlighter.highlight(code, language)) : normalized;
      if (generation !== this.generation) return;
      const locale = getLanguage() === 'ru' ? 'ru' : 'en';
      const markup = renderDiagramFigure(prepared, locale, 'obsidian-' + ++nextId, this.source, format);
      // The shared renderer validates the document and escapes authored values.
      const owner = this.containerEl.ownerDocument;
      const parsed = new DOMParser().parseFromString(markup, 'text/html');
      const figure = parsed.body.firstElementChild;
      if (!figure || figure.tagName !== 'FIGURE') throw new Error('Diagram: invalid renderer output');
      const rendered = owner.importNode(figure, true) as HTMLElement;
      if (this.settings.size !== 'auto') rendered.dataset.diagramSizeMode = this.settings.size;
      this.containerEl.append(rendered);
      if (this.settings.showEditButton) this.addEditButton(format, locale);
      this.dispose = this.runtimes.acquire(this.containerEl);
    } catch (error) {
      if (generation !== this.generation) return;
      this.containerEl.replaceChildren();
      const message = this.containerEl.createDiv({ cls: 'cvolo-visuals-error' });
      message.setAttribute('role', 'alert');
      message.textContent = error instanceof Error ? error.message : String(error);
    }
  }

  private addEditButton(format: DiagramFormat, locale: 'ru' | 'en') {
    // Keep the host's built-in source editing behavior. This shortcut is
    // useful when an interactive widget itself captures pointer events.
    const button = this.containerEl.ownerDocument.createElement('button');
    button.type = 'button';
    button.className = 'cvolo-visuals-edit';
    button.textContent = locale === 'ru' ? 'Редактировать Markdown' : 'Edit Markdown';
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      if (!editDiagram(this.app, this.containerEl, this.path, this.source, format, this.section ?? undefined)) {
        new Notice(locale === 'ru' ? 'Не удалось однозначно найти блок. Откройте исходный режим.' :
          'Cannot locate this diagram unambiguously. Open Source mode.');
      }
    });
    this.containerEl.prepend(button);
  }

  onunload() {
    this.generation++;
    this.dispose?.();
    this.dispose = undefined;
    this.containerEl.replaceChildren();
    this.containerEl.classList.remove('cvolo-visuals');
  }
}

/** Linked code joins the same preview runtime as its diagrams. */
class LinkedCodeChild extends MarkdownRenderChild {
  private dispose?: () => void;
  private generation = 0;
  constructor(container: HTMLElement, private readonly code: HTMLElement,
    private readonly block: NonNullable<ReturnType<typeof findLinkedCode>>, private readonly runtimes: NoteRuntimes, private readonly highlighter: OfflineHighlighter,
    private readonly highlightCode: boolean) {
    super(container);
  }

  onload() {
    const restore = renderLinkedLines(this.containerEl, this.code, this.block);
    const release = this.runtimes.acquire(this.containerEl);
    this.dispose = () => { release(); restore(); };
    const generation = ++this.generation;
    if (!this.highlightCode) return;
    void this.highlighter.highlight(this.block.source, this.block.language).then(tokens => {
      if (generation === this.generation && tokens) applyLinkedHighlights(this.containerEl, tokens);
    });
  }

  onunload() {
    this.generation++;
    this.dispose?.();
    this.dispose = undefined;
  }
}

export default class CvoloVisualsPlugin extends Plugin {
  private readonly runtimes = new NoteRuntimes();
  private highlighter = new OfflineHighlighter();
  private cvisSuggest?: CvisSuggest;
  settings: VisualSettings = { ...defaultSettings };

  async onload() {
    this.settings = readSettings(await this.loadData());
    this.addSettingTab(new VisualSettingsTab(this.app, this));
    this.cvisSuggest = new CvisSuggest(this.app);
    this.registerEditorSuggest(this.cvisSuggest);
    this.highlighter = new OfflineHighlighter();
    const render = (source: string, el: HTMLElement, context: MarkdownPostProcessorContext) => {
      const section = context.getSectionInfo(el);
      const openingLine = section?.text.split(/\r?\n/)[section.lineStart];
      context.addChild(new DiagramChild(el, source, openingLine, this.runtimes, this.highlighter, this.app, context.sourcePath, section, { ...this.settings }));
    };
    this.registerMarkdownCodeBlockProcessor('diagram', render);
    this.registerMarkdownPostProcessor((el, context) => {
      const blocks = Array.from(el.querySelectorAll<HTMLElement>('pre > code'));
      if (el.matches('pre')) {
        const code = el.querySelector<HTMLElement>(':scope > code');
        if (code && !blocks.includes(code)) blocks.push(code);
      }
      for (const code of blocks) {
        const pre = code.parentElement;
        if (!pre || code.closest('.cvolo-visuals, .cvolo-visuals-linked-code') ||
            !pre.closest('.markdown-preview-view, .markdown-source-view.is-live-preview')) continue;
        const section = context.getSectionInfo(pre) ?? context.getSectionInfo(el);
        if (!section) continue;
        const block = findLinkedCode(section, code.textContent ?? '');
        if (block) context.addChild(new LinkedCodeChild(pre, code, block, this.runtimes, this.highlighter, this.settings.highlightCode));
      }
    });
  }

  onunload() {
    this.cvisSuggest?.dispose();
    this.runtimes.dispose();
    this.highlighter.dispose();
  }
}
