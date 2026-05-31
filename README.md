# RePDF

RePDF is an Obsidian plugin for reading PDFs as research material. It lets you save PDF text highlights with page-aware visual overlays, key:value labels, research notes, and Markdown exports.

## Features

- Highlight selected PDF text and preserve the exact visual selection rectangles.
- Render highlights on the correct PDF page across multi-page documents.
- Keep highlights aligned when the PDF zoom level changes.
- Add research notes to saved highlights.
- Tag highlights with configurable key:value labels such as `chapter:introduction` or `purpose:evidence`.
- Browse, search, refresh, edit, and delete saved highlights from the RePDF highlight manager.
- Export PDF highlights to Markdown in bullet, labeled bullet, grouped-by-chapter, or table formats.

## Installation For Development

1. Clone this repository.
2. Install dependencies:

```bash
npm install
```

3. Build the plugin:

```bash
npm run build
```

4. Copy the plugin files into an Obsidian vault plugin folder:

```bash
mkdir -p /path/to/vault/.obsidian/plugins/obsidian-repdf-plugin
cp main.js manifest.json styles.css /path/to/vault/.obsidian/plugins/obsidian-repdf-plugin/
```

5. Reload Obsidian and enable `RePDF` in Community Plugins.

## Development

Run tests:

```bash
npm run test
```

Run TypeScript checks:

```bash
npm run typecheck
```

Build:

```bash
npm run build
```

## Notes

RePDF stores normalized page-relative highlight rectangles. Visual highlight positioning is based on stored rectangles, not text string matching, so highlights remain tied to the original PDF selection geometry.
