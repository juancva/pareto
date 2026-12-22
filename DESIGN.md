# Design

What the interface is made of and how to rebrand it. How to build screens with it (layout, forms, tables, dialogs, accessibility) is in [docs/standards/frontend-ui.md](docs/standards/frontend-ui.md).

## Foundation

| Piece      | Choice                                                                                                      |
| ---------- | ----------------------------------------------------------------------------------------------------------- |
| Components | shadcn/ui, style `radix-vega`, base color `stone` (`apps/web/components.json`)                              |
| Styling    | Tailwind v4, configured only in `apps/web/app/globals.css`. There is no `tailwind.config.ts`                |
| Colors     | OKLCH values in CSS variables, one set in `:root` (light) and one in `.dark`                                |
| Dark mode  | `next-themes`, class strategy, follows the system by default. The choice is saved in the user's profile     |
| Font       | Geist, loaded in `apps/web/app/layout.tsx` as `--font-sans`. Headings use the same font by `--font-heading` |
| Icons      | Lucide                                                                                                      |
| Toasts     | Sonner, one `<Toaster>` in the root layout, top right                                                       |

The palette is neutral with one accent: blue for primary actions. Everything else that has color carries a meaning (error, success, warning).

## Tokens

`globals.css` is the only source of values. Components name a role, never a color.

| Token                                                         | Use                                                            |
| ------------------------------------------------------------- | -------------------------------------------------------------- |
| `background` / `foreground`                                   | Page and body text                                             |
| `card`, `popover` (each with `-foreground`)                   | Raised surfaces; floating surfaces such as menus               |
| `primary` / `primary-foreground`                              | The main action and selected states                            |
| `secondary` / `secondary-foreground`                          | Lower emphasis actions                                         |
| `muted` / `muted-foreground`                                  | Quiet surfaces, descriptions, placeholders                     |
| `accent` / `accent-foreground`                                | Hover and highlight                                            |
| `destructive`, `success`, `warning` (each with `-foreground`) | Status. Always with an icon or text, never color alone         |
| `border`, `input`, `ring`                                     | Edges, control borders, focus                                  |
| `border-divider`                                              | Divider between page sections; slightly stronger than `border` |
| `sidebar-*`                                                   | The sidebar has its own set, so it can be themed apart         |
| `chart-1` to `chart-5`                                        | Data series, same blue ramp in both themes                     |

A surface token and its `-foreground` pair go together: `bg-card text-card-foreground`.

Radius comes from one value, `--radius: 0.625rem`. The scale from `rounded-sm` (0.6x) to `rounded-4xl` (2.6x) is calculated from it.

Motion: `globals.css` turns animations off when the user prefers reduced motion. Do not work around it.

### Add a token

A color with no token gets a token first, in three places of `globals.css`:

```css
:root {
  --brand: oklch(0.55 0.2 270);
  --brand-foreground: oklch(0.97 0.01 270);
}
.dark {
  --brand: oklch(0.45 0.18 270);
  --brand-foreground: oklch(0.97 0.01 270);
}
@theme inline {
  --color-brand: var(--brand);
  --color-brand-foreground: var(--brand-foreground);
}
```

Then use `bg-brand text-brand-foreground`.

## Component rules

- Only semantic tokens. No hex, no `bg-blue-500`, no `text-black`. One exception: the backdrop of a dialog or sheet uses `bg-black/50`, because `foreground` turns light in dark mode and would wash the page out instead of dimming it.
- `components/ui/` is managed by the shadcn CLI. Add with `pnpm dlx shadcn@latest add <name>` from `apps/web`; change looks through tokens, variants and `cn()`, not by editing the file.
- Headings, links and lists get their base style from `globals.css`. `<p>` does not, on purpose: tooltips render a bare `<p>`. Use `prose` for long text.
- Look for an existing component before building one. The order is in [frontend-ui.md](docs/standards/frontend-ui.md) section 1.
- New unstyled primitives use Base UI; existing Radix ones stay ([ADR-0076](docs/adr/0076-intent-migrate-base-ui.md)).
- Page content goes inside `PageShell` (`apps/web/components/page-shell.tsx`), which owns width and padding.
- Rich text input is `RichTextEditor` (`apps/web/components/rich-text-editor.tsx`). It loads the editor only on the routes that use it. Save its HTML through `sanitizeHtml()` and show it with `HtmlRenderer`.
- Visible English text is in sentence case.
- Registries configured besides shadcn: `@shadcnblocks` (Pro blocks need your own license and `SHADCNBLOCKS_API_KEY`) and `@diceui`.

Emails cannot read CSS variables, so they keep literal values in their own token files. See [integrations.md](docs/standards/integrations.md) and change them together with the brand.

## Rebrand

The app name and support email are data: an admin edits them in `/admin/settings`, and pages and emails follow. The rest is changed once, in code.

| What                     | Where                                                                                                                                                                      |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App name, support email  | `/admin/settings`, or the `app_settings` rows in `supabase/seed.sql`                                                                                                       |
| Fallback name            | `FALLBACK_APP_NAME` in `apps/web/lib/settings/get-public-app-settings.ts`, `MARKETING_LOGO` in `apps/web/lib/marketing/site-config.ts`                                     |
| Primary color            | `--primary` and `--primary-foreground`, light and dark, in `globals.css`. Also `--sidebar-primary` and `--chart-*`, which use the same blue                                |
| Roundness                | `--radius` in `globals.css`                                                                                                                                                |
| Font                     | The `next/font/google` import in `apps/web/app/layout.tsx`. Keep the variable name `--font-sans`                                                                           |
| Logo in the app          | The SVG in `apps/web/components/pareto-logo.tsx`                                                                                                                           |
| Favicon and share images | `favicon.ico`, `opengraph-image.png` and `twitter-image.png` in `apps/web/app/`                                                                                            |
| Email logo               | `supabase/storage/app-assets/branding/email-logo.png`. A horizontal PNG, because mail clients do not render SVG ([ADR-0130](docs/adr/0130-email-logo-storage-constant.md)) |
| Email colors             | `apps/web/lib/email/styles.ts` and `supabase/functions/_shared/email-styles.ts`                                                                                            |
| Site description         | `description` in `apps/web/app/layout.tsx`, and `apps/web/public/llms.txt`                                                                                                 |

Leave `background`, `card`, `muted`, `border` and the status colors alone unless the brand really needs it: they work with any accent. After changing `--primary`, check that its foreground still has a contrast of at least 4.5:1 in both themes.

To start from another preset, design it at [ui.shadcn.com/create](https://ui.shadcn.com/create), paste its tokens into `globals.css` and set `style` in `components.json`.
