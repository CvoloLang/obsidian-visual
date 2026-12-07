# Cvolo Visuals for Obsidian

Standalone Obsidian host for the Cvolo Visuals renderer. Targets Obsidian 1.15.1 and later. No server, remote resources, or author-provided JavaScript are required.

## Installation

Download `main.js`, `manifest.json` and `styles.css` from [release v0.7.3](https://github.com/CvoloLang/obsidian-visual/releases/tag/v0.7.3). Copy all three into your vault's .obsidian/plugins/cvolo-visuals/ directory, then enable Cvolo Visuals in Settings > Community plugins. Restart Obsidian if needed.

Copy a diagram, diagram json, diagram toml or diagram cvis fenced block from the Book into a note. The plugin recognizes JSON, TOML and CVIS content and uses the same validated SVG renderer and interactive runtime. The Book's bundled style libraries are included at build time.

CVIS is compiled locally, with compile errors reported in the affected block. The original CVIS source is preserved by View source, Copy Markdown and Edit Markdown. In version 0.7.0, explicit `diagram cvis` fences support native editor completion while typing an identifier in Source mode or editing the fence in Live Preview. Suggestions come from the bundled CVIS language server, running offline in a Web Worker. Inline editor diagnostics are not included yet.

For an offline smoke test, paste this block into any vault, independently of the Cvolo Book:

```diagram cvis
diagram "Project counter"
{
    slider count = 0 in 0..10;

    action next "Next" when count < 10
    {
        count += 1;
    }

    action clear "Reset"
    {
        reset count;
    }

    metric "Count"
    {
        code = formatNumber(count);
    }
}
```

Switch to Reading View or Live Preview, click Next and Reset, then inspect the source from the diagram menu. The displayed source must remain CVIS. In Source mode, replace `code` temporarily with `co` and check that the completion popup offers `code`. Select it, then check that the diagram renders again. Repeat with the network disconnected. These steps require a real Obsidian installation and are not covered by the browser mock.

## Settings and custom styles

Open Settings > Cvolo Visuals. Choose the initial diagram size (Automatic, Fit to width or Original size), toggle offline highlighting and the Live Preview edit button, or enter a visible vault-relative style library folder such as `Visuals/Styles`. Reopen a note to apply changed settings or edited libraries.

For example, create `Visuals/Styles/custom.toml`:

```toml
[styles.cell]
fill = "#123456"
```

Use `styleLibrary = "custom"` in a TOML diagram (or `"styleLibrary": "custom"` in JSON), and `styleRef = "cell"` on the desired element. A custom file overrides the bundled library of the same filename; extensionless names prefer TOML before JSON. An empty folder setting disables custom lookups. The plugin reads only requested files through the Vault API; it rejects traversal, oversized files and invalid style data, and never writes to the vault.

Version 0.7.3 uses Visuals and CVIS 0.3.0, matching Book Engine 0.1.2. It supports explicit numeric steps, shared state, dynamic edges, memory masks, numeric editor projections and structure layout expressions in CVIS.

## Development

From the repository root, using Node.js 22.12 or later:

```sh
npm install
npm test
npm run build
```

The three installable files are generated in dist/. To smoke-test the built bundle with a browser-based mock of the Obsidian API:

```sh
npx playwright install chromium
npm run test:browser
```

## Scope and limitations

Reading View and Live Preview diagrams share a runtime within their respective pane. Live Preview uses Obsidian's native code block processor; use Edit Markdown to move the editor cursor into the authored fence. Ambiguous or stale matches are refused instead of editing the wrong block. Compatible `shared` controls synchronize across rendered diagrams, and code fences with `visual-id` can be linked to diagram inspection. Ambiguous code matches are left unchanged. Separate preview panes have independent state. Embedded literal code and linked source blocks use offline Shiki highlighting with the Book's grammar files and light/dark themes. Unsupported or failed tokenization falls back to plain text. The engine is initialized lazily and disposed on plugin unload. Live Preview behavior has browser-mock tests, but real Obsidian, nested embeds, pop-out windows, mobile and Obsidian 1.16 early access require manual verification; state is not persisted when a pane is recreated. The plugin is not submitted to the Community Plugins directory.
