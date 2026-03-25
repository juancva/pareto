---
paths:
  - "**/*.tsx"
  - "**/*.jsx"
  - "**/*.css"
---

# Design System Enforcement

When writing or editing `.tsx`, `.jsx`, `.css`, or `.module.css` files, enforce design system compliance on NEW code in the diff.

## Trigger

You just created (Write) or modified (Edit) a file matching `**/*.tsx`, `**/*.jsx`, `**/*.css`.

## Checks (apply to new/changed code only — don't flag existing untouched code)

### 1. No hardcoded colors

Flag any of these in new code:
- Hex values: `#fff`, `#1a1a2e`, `#000000`
- RGB/HSL: `rgb(`, `rgba(`, `hsl(`
- Tailwind palette colors: `bg-blue-500`, `text-red-600`, `border-gray-300`

**Allowed:** Semantic tokens only — `bg-background`, `text-foreground`, `text-muted-foreground`, `bg-primary`, `bg-destructive`, `border-border`, `bg-accent`, `text-primary-foreground`, etc.

**Exception:** `dark:` variants for custom styles not covered by semantic tokens (e.g., `dark:bg-blue-950` when no semantic equivalent exists). Must be documented with `{/* ds-exception: reason */}`.

### 2. No arbitrary Tailwind values

Flag any of these in new code:
- Arbitrary spacing: `p-[13px]`, `m-[22px]`, `gap-[7px]`
- Arbitrary font sizes: `text-[17px]`, `text-[0.9rem]`
- Arbitrary border radius: `rounded-[7px]`
- Arbitrary widths/heights that bypass the scale: `w-[437px]`

**Allowed:** Tailwind scale values only — `p-4`, `gap-6`, `text-sm`, `rounded-md`, etc.

**Exception:** Layout-specific values where no scale value fits (e.g., `max-w-[65ch]` for prose). Must be documented with `{/* ds-exception: reason */}`.

### 3. No inline styles

Flag `style={{ }}` in JSX.

**Exception:** Dynamic values computed at runtime (e.g., `style={{ width: `${percentage}%` }}`). Must include `{/* ds-exception: dynamic value */}`.

### 4. No custom fonts outside system config

Flag `font-family` declarations outside `tailwind.config.ts` or `globals.css`.

### 5. Custom component gate

When creating a new component that doesn't use any shadcn/ui or platform component as its base:
- Must show evidence of `/find-ui-components` search (or document why it was skipped)
- Must have user approval before implementation
- Surface as `[improvement: should-fix]` if no search evidence found

## Enforcement behavior

- **New code in diff:** Flag violations as `[improvement: should-fix]` with the fix
- **Existing untouched code:** Don't flag (prevents noise on legacy code)
- **Non-blocking:** Never stop development. Surface at end of response, bundled.

## Standards referenced

This rule enforces these standards (consult for full details):
- `agent-os/standards/frontend/tailwind-design-tokens.md`
- `agent-os/standards/frontend/platform-first-ui.md`
- `agent-os/standards/frontend/typography-spacing-system.md`
