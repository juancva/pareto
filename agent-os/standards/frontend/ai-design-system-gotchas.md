# AI Design System Gotchas

Common anti-patterns in AI-generated UI code. These apply to any AI assistant generating frontend code, not just specific providers.

## 1. Token Violations

AI defaults to Tailwind palette colors (`bg-blue-500`, `text-red-600`, `border-gray-300`) instead of semantic tokens (`bg-primary`, `text-destructive`, `border-border`).

**Fix:** All colors must use semantic tokens from `globals.css`. If no token exists, create the CSS variable in both `:root` and `.dark`, register in `@theme inline`, then use it.

**Detection:** `design-system-enforcement` rule Check 1.

## 2. Over-Abstraction

AI wraps platform primitives unnecessarily: `CustomButton` wrapping shadcn `Button`, `AppDialog` wrapping `Dialog`, `FormInput` wrapping `Input`.

**Fix:** Use shadcn/ui primitives directly. Extend via `cn()`, `cva()` variants, or CSS variables. Only create wrappers when adding genuine behavior (not just default props).

**Detection:** `design-system-enforcement` rule Check 18.

## 3. Missing Async States

AI renders only the happy path. Components that fetch data show the success state but omit loading skeletons, error recovery, and empty states.

**Fix:** Every `useQuery`/data-fetching component must handle: loading (skeleton matching content layout), error (`isError` + refetch Retry button), empty (guidance message + CTA), success. Fire-and-forget mutations (`useMutation` for delete/update) are exempt.

**Detection:** `design-system-enforcement` rule Check 16. Standard: `frontend/async-ui-states`.

## 4. Verbose Markup

AI generates unnecessary wrapper `<div>` elements that add no className, event handler, ref, or semantic meaning. Increases DOM depth and hurts readability.

**Fix:** Remove wrapper divs whose only child is another div or single component, unless the wrapper has `ref`, `className`, event handlers, or semantic attributes. `/deslop` also catches these at branch level.

**Detection:** `design-system-enforcement` rule Check 17.

## 8. Rich Text Editor Style Leakage

AI uses editor extensions (e.g., TipTap `TextAlign`) to apply visual presentation styles to prose content. This bakes inline styles (`style="text-align: justify"`) into the HTML stored in the DB. Changing the design later requires a DB migration.

**Fix:** Apply presentation styles at the CSS render layer, not in the editor. For content rendered via `HtmlRenderer` (`prose` class), use Tailwind selectors on the container.

```tsx
// WRONG: TextAlign extension stores style="" in DB-persisted HTML
// and requires setting per-paragraph — visual change = DB migration

// CORRECT: CSS selector on the render container
<article className="[&_.prose_p]:text-justify">
  <HtmlRenderer html={data.content_html} />
</article>
```

**Rule:** Stored HTML must be presentation-agnostic. Visual formatting belongs in CSS, not in editor-generated markup. One CSS change applies to all existing and future content without touching the DB or the editor config.

**Code path:** `apps/web/app/(marketing)/legal/layout.tsx`

---

## Deferred (activate when relevant features are built)

The following categories are documented for future use. Do not enforce until the project has the corresponding features.

### 5. Streaming UI Patterns (deferred: AI/chat features)

- Prose content needs `prose` class for readable line-height and spacing
- Streaming text should use skeleton pulse during initial load, then fade-in
- Scroll containment: `overflow-anchor: auto` to keep user's scroll position during streaming

### 6. Chat UI Conventions (deferred: AI/chat features)

- Message list uses `flex-col-reverse` for auto-scroll to newest
- User messages right-aligned (`ml-auto`), AI messages left-aligned
- Consistent avatar sizing and spacing between message groups
- Typing indicator uses animated dots, not spinner

### 7. AI Loading States (deferred: AI/chat features)

- Initial load: skeleton matching expected output shape
- Streaming: progressive content reveal (not spinner)
- Tool use: step indicator showing which tool is running
- Error: specific message (rate limit vs network vs content filter) with retry
