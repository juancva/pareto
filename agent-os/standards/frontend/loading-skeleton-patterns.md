# Loading Skeleton Patterns

When to reuse a generic skeleton vs. build a custom one, and how to build skeletons that do not lie about the content they replace. Complements `async-ui-states` (skeletons over spinners, 4 states) and `content-area-layout` (skeleton spacing + width cap); this standard owns the generic-vs-custom decision and the construction rules.

## The core rule: a skeleton is a promise

A skeleton tells the user "content of THIS shape is coming". A wrong-shaped skeleton breaks that promise twice: the user re-orients when real content lands, and the layout shifts (CLS). A skeleton that mirrors the landed content is invisible; a mismatched one is worse than a spinner.

## Generic vs. custom decision

| Situation | Verdict |
|---|---|
| Screens share chrome: same Card/header/table shape, equivalent dimensions | **Generic, parameterized.** One skeleton with props (`variant`, `columnCount`, `rowCount`). Examples: `AuthFormSkeleton` (variant per auth form), `DataTableSkeleton` (columnCount per table). |
| Content shape differs enough that the wrong skeleton causes visible reflow or re-orientation when content lands | **Custom per surface.** Example: Account subtabs (Profile = avatar+form, Security = 2 action cards, Appearance = option grid) each get their own tab skeleton, selected by `activeTab`. |
| One screen, several structurally different states (tabs, steps, modes) behind ONE Suspense boundary | **One component, per-state bodies.** Keep a single exported skeleton that switches its body on the same prop that drives the real UI (`AccountPageSkeleton({ activeTab })`). Never N exported near-duplicates. |

Order of preference: parameterize an existing skeleton > add a body variant to it > create a new component. Creating a second skeleton for the same chrome is drift, not coverage.

## Construction rules

1. **Copy the real component's layout classes.** Same container (`Card`, not raw divs), same `gap-*`, same `max-w-*` cap (see `content-area-layout` "Skeletons inherit the cap"). Design-system primitives track token changes automatically; raw div approximations drift.
2. **Match final dimensions.** Each `Skeleton` block approximates the rendered element's height (`h-9` for inputs/buttons, `h-5`/`h-4` for text lines). Measured arbitrary values (e.g. `h-[104px]` for a composed option card) are allowed WITH a comment stating what they mirror; this is the CLS guard, not a spacing-scale violation.
3. **`aria-busy="true"` on the skeleton root.** Screen readers announce loading instead of reading decorative boxes.
4. **Derive structure from the same SSoT as the real UI.** If tabs come from `ACCOUNT_TABS`, the skeleton's tab bar maps over `ACCOUNT_TABS`; if a table renders N columns, the skeleton takes `columnCount`. Hardcoded counts drift silently when the real UI changes.
5. **Share fragments across loading states.** When a Suspense fallback and a client mounted-gate cover the same content, they must render the SAME fragment (e.g. `ThemeOptionsSkeleton` used by both the appearance tab fallback and `AppearanceSettings`' mounted gate). Two hand-rolled copies of "the same" skeleton always diverge.
6. **Skeletons live next to their feature** (`components/<feature>/<name>-skeleton.tsx`) and are server-safe (no `"use client"`) so any Suspense fallback can use them.

## Canonical exemplars

| Pattern | Exemplar |
|---|---|
| Parameterized generic (forms) | `apps/web/components/auth/auth-form-skeleton.tsx` (`variant`, `noCard`) |
| Parameterized generic (tables) | `apps/web/components/data-table/data-table-skeleton.tsx` (`columnCount`, `rowCount`) |
| Per-state custom behind one boundary | `apps/web/components/account/account-page-skeleton.tsx` (`activeTab` selects the tab body) |
| Shared fragment across loading states | `ThemeOptionsSkeleton` (same file, reused by `AppearanceSettings`) |

## Anti-patterns

- One skeleton shaped like state A used as fallback for states A, B, and C (the bug this standard exists to prevent).
- Inline `animate-pulse` divs instead of the `Skeleton` primitive (invisible to audits, drifts on token changes).
- Skeleton wider than the content's `max-w-*` cap (escapes the panel while loading).
- Hardcoded item counts where the real UI derives them from a constant or prop.

## Review checklist

- [ ] Does the skeleton's shape match what lands, for EVERY state the boundary covers?
- [ ] Built from `Skeleton` + the same layout primitives/classes as the real component?
- [ ] `aria-busy="true"` on the root?
- [ ] Structure derived from the same SSoT (tab list, column count) as the real UI?
- [ ] No duplicate skeleton already exists for this chrome (check `docs/architecture/technical-inventory/components.md`)?
