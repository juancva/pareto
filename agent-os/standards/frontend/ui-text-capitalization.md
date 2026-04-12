# UI Text Capitalization

**Blueprint default:** use **sentence case** for all user-visible English strings (nav labels, page titles, buttons, form labels, table headers, dialog titles, toasts). Capitalize the first word and proper nouns only; keep acronyms as usual (API, MFA).

**BAD:** `Save Changes`, `Audit Logs` (nav), `Forgot Password` (button).  
**GOOD:** `Save changes`, `Audit logs`, `Forgot password`.

## Sentence case (default)

| Surface                                         | Rule                                                                     | Examples                                                      |
| ----------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------- |
| `Button`, links that are actions                | Sentence case                                                            | `Deactivate account`, `View audit logs`                       |
| `Label`, helper text, placeholders              | Sentence case                                                            | `Email address`, `Search users`                               |
| `<h1>`, `metadata.title`                        | Same string, sentence case                                               | `Audit logs`, `App settings`                                  |
| Sidebar / primary nav                           | Sentence case                                                            | `Audit logs`, `App settings`                                  |
| `DialogTitle`, `SheetTitle`, `AlertDialogTitle` | Sentence case (short title) or sentence case for full-sentence questions | `Delete user?` / `Are you sure you want to delete this user?` |
| Table column headers                            | Sentence case (short labels)                                             | `Timestamp`, `Created at`                                     |
| Toasts, empty states                            | Sentence case                                                            | `No results found`                                            |

## Exceptions

- **Proper nouns and product names:** Blueprint, Supabase, Next.js, GitHub.
- **Acronyms:** `API`, `URL`, `SSO` (do not lower-case).
- **User-generated content:** never re-capitalize; display as stored.
- **`aria-label` / `title`:** match the visible text rule next to the control (avoid Title Case in aria if the label is sentence case).

## Fork variants (not Blueprint default)

Teams may choose a different convention when forking. Do not mix styles without documenting the choice.

| Mode                                       | Where it applies                                            | Tradeoff                                               |
| ------------------------------------------ | ----------------------------------------------------------- | ------------------------------------------------------ |
| **Sentence everywhere** (this boilerplate) | All UI                                                      | One rule; matches Material Design 3 / Fluent.          |
| **Hybrid**                                 | Title Case for nav + page titles; sentence for buttons/body | “Enterprise” look; two rules, easier to get wrong.     |
| **Title Case everywhere**                  | All UI                                                      | Rarely recommended; heavy on buttons and long strings. |

**Human decision step:** see `docs/product/fork-checklist-ui-copy.md` (pros/cons and when to pick each). After choosing, update visible strings and keep agent-os in sync if you change the default for your fork.

## i18n

These rules apply to **English source strings** in the template. Translated locales may follow target-language conventions; keep keys and English defaults consistent with this standard unless the fork overrides.

## Rules

- Default **sentence case** for Blueprint; no Title Case in nav or `h1` unless the fork checklist selects hybrid/title mode.
- **`metadata.title` and `<h1>`** should use the **same** wording and casing (see `seo-basics`).
- See also: `typography-spacing-system`, `admin-ui-patterns`, `naming-conventions`, `seo-basics`, `touch-target-minimum`
