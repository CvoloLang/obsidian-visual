import { enhanceDiagrams } from '@cvolo/visuals/client';

type Runtime = { users: number; dispose: () => void };

/** A preview pane owns one delegated runtime, regardless of block count. */
export class NoteRuntimes {
  private readonly roots = new Map<HTMLElement, Runtime>();
  private readonly waiting = new Set<() => void>();

  acquire(container: HTMLElement): () => void {
    // Obsidian can load a render child before inserting its DOM. Avoid
    // permanently assigning that block an isolated runtime in that case.
    if (!container.isConnected) {
      let release: (() => void) | undefined;
      const observer = new MutationObserver(() => {
        if (!container.isConnected) return;
        observer.disconnect();
        release = this.acquire(container);
      });
      observer.observe(container.ownerDocument, { childList: true, subtree: true });
      const cancel = () => { observer.disconnect(); release?.(); this.waiting.delete(cancel); };
      this.waiting.add(cancel);
      return cancel;
    }
    const root = this.rootFor(container);
    let runtime = this.roots.get(root);
    if (!runtime) {
      runtime = { users: 0, dispose: enhanceDiagrams(root) };
      this.roots.set(root, runtime);
    }
    runtime.users++;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      if (this.roots.get(root) !== runtime) return;
      if (--runtime.users === 0) {
        this.roots.delete(root);
        runtime.dispose();
      }
    };
  }

  private rootFor(container: HTMLElement): HTMLElement {
    const host = container.closest<HTMLElement>('.markdown-preview-view, .cm-content');
    if (host?.matches('.markdown-preview-view')) return host;
    if (host?.closest('.markdown-source-view.is-live-preview')) return host;
    return container;
  }

  dispose() {
    for (const cancel of this.waiting) cancel();
    this.waiting.clear();
    for (const runtime of this.roots.values()) runtime.dispose();
    this.roots.clear();
  }
}
