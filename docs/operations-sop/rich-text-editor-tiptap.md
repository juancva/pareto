---
TITLE: Rich Text Editor (Tiptap) Setup
AI_CONTEXT: Load when adding rich text editing to a feature, extending the editor with new extensions, or troubleshooting SSR issues with Tiptap.
DEPENDENCIES:
  - ../architecture/technical-inventory/components.md
TECH: [nextjs, tiptap]
---

# Rich Text Editor (Tiptap) Setup

How the rich text editor works in this project, how to extend it, and how to reuse it for other features.

---

## Architecture

The editor is **Minimal Tiptap**, installed from the shadcn registry. It provides a toolbar-equipped Tiptap editor pre-wired with common extensions.

**Key files:**

| File                                                    | Purpose                                                       |
| ------------------------------------------------------- | ------------------------------------------------------------- |
| `components/minimal-tiptap/`                            | Vendor directory (Minimal Tiptap registry block)              |
| `components/minimal-tiptap/hooks/use-minimal-tiptap.ts` | Extension registration and `useEditor` config                 |
| `components/rich-text-editor.tsx`                       | Project wrapper: `RichTextEditor` (dynamic import, props API) |
| `components/html-renderer.tsx`                          | `HtmlRenderer`: sanitized HTML display for public pages       |
| `lib/sanitize-html.ts`                                  | `sanitizeHtml()` via `isomorphic-dompurify`                   |

---

## Extensions

**Bundled via StarterKit** (no separate install needed): Document, Paragraph, Text, Bold, Italic, Strike, Code, Heading (1-6), Blockquote, BulletList, OrderedList, ListItem, HardBreak, HorizontalRule, History (undo/redo), Dropcursor, Gapcursor.

**Additional extensions** (installed separately by Minimal Tiptap):

| Extension         | Package                                 | Purpose                         |
| ----------------- | --------------------------------------- | ------------------------------- |
| Image             | `@tiptap/extension-image`               | Inline images                   |
| Color             | `@tiptap/extension-color`               | Text color                      |
| TextStyle         | `@tiptap/extension-text-style`          | Required by Color               |
| CodeBlockLowlight | `@tiptap/extension-code-block-lowlight` | Syntax-highlighted code blocks  |
| Link              | `@tiptap/extension-link`                | Clickable hyperlinks            |
| Placeholder       | `@tiptap/extension-placeholder`         | Ghost text when editor is empty |
| Underline         | `@tiptap/extension-underline`           | Underline formatting            |
| TextAlign         | `@tiptap/extension-text-align`          | Left/center/right/justify       |

---

## Adding New Extensions

1. Install the extension:

```bash
pnpm add @tiptap/extension-xxx
```

2. Register it in `components/minimal-tiptap/hooks/use-minimal-tiptap.ts`:

```typescript
import { ExtensionName } from "@tiptap/extension-xxx";

// Inside the extensions array:
extensions: [
  // ... existing extensions
  ExtensionName.configure({
    /* options */
  }),
];
```

3. If the extension needs a toolbar button, add it to the toolbar components in `components/minimal-tiptap/components/`.

---

## SSR Gotchas

Tiptap uses browser APIs (`document`, `window`) internally. Two safeguards are required:

1. **Dynamic import with `ssr: false`** on the editor component:

```typescript
import dynamic from "next/dynamic";

const RichTextEditor = dynamic(
  () => import("@/components/rich-text-editor").then((m) => ({ default: m.RichTextEditor })),
  { ssr: false },
);
```

2. **`immediatelyRender: false`** in the `useEditor` call (already set in `use-minimal-tiptap.ts`). Without this, Tiptap tries to render on the server and crashes.

Both are already configured. Do not remove either safeguard.

---

## HTML Sanitization

All HTML from the editor is sanitized before storage and before rendering using `isomorphic-dompurify` via `lib/sanitize-html.ts`.

**`sanitizeHtml(html: string): string`** strips dangerous tags (script, iframe, object, embed) and attributes (onclick, onerror, javascript: URIs) while preserving safe formatting.

**Vercel ESM fix:** `isomorphic-dompurify` requires `jsdom` at runtime on the server. The default `jsdom` version ships as CommonJS, which breaks Vercel's ESM bundler. A `pnpm.overrides` entry pins `jsdom@25.0.1` (the ESM-compatible version) to resolve this.

```json
"pnpm": {
  "overrides": {
    "jsdom": "25.0.1"
  }
}
```

---

## Reusing for Other Features

`RichTextEditor` and `HtmlRenderer` are feature-agnostic. To add rich text to another feature (blog posts, help articles, email previews):

1. Import `RichTextEditor` (via dynamic import) for the editing UI
2. Import `HtmlRenderer` for read-only display
3. Store the HTML string in your table column (type `text`)
4. Always pass content through `sanitizeHtml()` before storage

Example:

```typescript
// Editor
<RichTextEditor
  content={draft}
  onChange={setDraft}
  placeholder="Write your article..."
/>

// Display
<HtmlRenderer html={sanitizedContent} />
```

---

## Vendor File Lint Fixes

Four Minimal Tiptap vendor files required `/* eslint-disable */` comments for React 19 lint rules (`react-compiler/react-compiler`, unused vars). These are pre-existing vendor patterns, not project code issues. Do not remove the disable comments.

---

## Known Gotcha: Tooltip Import Patch

`components/minimal-tiptap/components/toolbar-button.tsx` uses a patched import for `@radix-ui/react-tooltip`. The `TooltipContent` props type is imported via `ComponentPropsWithoutRef<typeof TooltipContent>` instead of the deprecated `React.ComponentProps` form, fixing a TypeScript compatibility issue with React 19 types.
