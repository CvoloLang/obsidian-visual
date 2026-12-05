import { EditorSuggest, type App, type Editor, type EditorPosition, type EditorSuggestContext, type EditorSuggestTriggerInfo, type TFile } from 'obsidian';
import languageSource from '@cvolo/cvis/browser/language?raw';
import { completionDocument } from './completion-document.ts';

type Position = { line: number; character: number };
type Item = { label: string; detail?: string; insertText?: string; insertTextFormat?: number; additionalTextEdits?: unknown[]; textEdit?: { newText: string; range?: { start: Position; end: Position } } };
type Reply = { items: Item[] } | Item[] | null;

/** The published browser language server runs locally, without a separate installation. */
class CompletionClient {
  private worker?: Worker;
  private ready?: Promise<unknown>;
  private workerUrl?: string;
  private sequence = 0;
  private pending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();

  private start() {
    this.workerUrl = URL.createObjectURL(new Blob([languageSource], { type: 'text/javascript' }));
    try {
      this.worker = new Worker(this.workerUrl, { type: 'module' });
    } catch (error) {
      this.dispose();
      throw error;
    }
    this.worker.onmessage = ({ data }) => {
      if (data.method === 'visuals/startupError') {
        this.dispose(new Error(data.params?.message ?? 'CVIS language server startup failed'));
        return;
      }
      const pending = this.pending.get(data.id);
      if (!pending) return;
      this.pending.delete(data.id);
      clearTimeout(pending.timer);
      if (data.error) pending.reject(new Error(data.error.message));
      else pending.resolve(data.result);
    };
    this.worker.onerror = event => this.dispose(new Error(event.message || 'CVIS language worker failed'));
    this.ready = this.request('initialize', { processId: null, rootUri: null, capabilities: {} }).then(() => {
      this.notify('initialized', {});
      if (this.workerUrl) URL.revokeObjectURL(this.workerUrl);
      this.workerUrl = undefined;
    });
  }

  private notify(method: string, params: unknown) {
    this.worker?.postMessage({ jsonrpc: '2.0', method, params });
  }

  private request(method: string, params: unknown): Promise<any> {
    const id = ++this.sequence;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('CVIS language server timed out'));
      }, 5000);
      this.pending.set(id, { resolve, reject, timer });
      this.worker!.postMessage({ jsonrpc: '2.0', id, method, params });
    });
  }

  async complete(source: string, position: Position): Promise<Item[]> {
    if (!this.worker) this.start();
    await this.ready;
    const uri = 'file:///completion-' + ++this.sequence + '.cvis';
    this.notify('textDocument/didOpen', { textDocument: { uri, languageId: 'visuals', version: 1, text: source } });
    try {
      const result: Reply = await this.request('textDocument/completion', { textDocument: { uri }, position });
      return Array.isArray(result) ? result : result?.items ?? [];
    } finally {
      this.notify('textDocument/didClose', { textDocument: { uri } });
    }
  }

  dispose(error = new Error('CVIS language server stopped')) {
    this.worker?.terminate();
    if (this.workerUrl) URL.revokeObjectURL(this.workerUrl);
    this.workerUrl = undefined;
    this.worker = undefined;
    this.ready = undefined;
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
  }
}

type Suggestion = { item: Item; editor: Editor; source: string; from: EditorPosition; to: EditorPosition; cursor: EditorPosition; text: string };

/** Restrict suggestions and edits to the current explicit CVIS fence. */
export class CvisSuggest extends EditorSuggest<Suggestion> {
  private readonly client = new CompletionClient();

  constructor(app: App) {
    super(app);
  }

  onTrigger(cursor: EditorPosition, editor: Editor, _file: TFile | null): EditorSuggestTriggerInfo | null {
    const doc = completionDocument(editor.getValue(), cursor);
    if (!doc) return null;
    return { start: { line: cursor.line, ch: cursor.ch - doc.prefix.length }, end: cursor, query: doc.prefix };
  }

  async getSuggestions(context: EditorSuggestContext): Promise<Suggestion[]> {
    const { editor, end: cursor } = context;
    const source = editor.getValue();
    const doc = completionDocument(source, cursor);
    if (!doc) return [];
    try {
      const items = await this.client.complete(doc.source, doc.position);
      if (editor.getValue() !== source) return [];
      return items.filter(item => item.insertTextFormat !== 2 && !item.additionalTextEdits?.length && item.label.startsWith(doc.prefix))
        .flatMap(item => {
          const range = item.textEdit?.range;
          if (item.textEdit && !range) return [];
          const from = range ? { line: range.start.line + doc.firstLine, ch: range.start.character } : context.start;
          const to = range ? { line: range.end.line + doc.firstLine, ch: range.end.character } : cursor;
          if (from.line !== cursor.line || to.line !== cursor.line || from.ch < 0 || to.ch < from.ch || to.ch > editor.getLine(cursor.line).length) return [];
          return [{ item, editor, source, from, to, cursor, text: item.textEdit?.newText ?? item.insertText ?? item.label }];
        });
    } catch (error) {
      console.warn('Cvolo Visuals: completion failed', error);
      return [];
    }
  }

  renderSuggestion(suggestion: Suggestion, el: HTMLElement) {
    el.textContent = suggestion.item.label;
    if (suggestion.item.detail) el.title = suggestion.item.detail;
  }

  selectSuggestion(suggestion: Suggestion) {
    const { editor, source, cursor, from, to, text } = suggestion;
    const current = editor.getCursor();
    if (editor.getValue() !== source || current.line !== cursor.line || current.ch !== cursor.ch) return;
    editor.replaceRange(text, from, to);
  }

  dispose() {
    this.client.dispose();
    this.close();
  }
}
