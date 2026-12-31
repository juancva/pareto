# Design

What the interface is made of and how to rebrand it. How to build screens with it (layout, forms, tables, dialogs, accessibility) is in [docs/standards/frontend-ui.md](docs/standards/frontend-ui.md).

## Character

Simple enough for a person who never uses technical software. The reference is an everyday app, such as Todoist or Venmo, not a developer tool or an admin console. This covers every screen outside `/admin`, where the operator needs dense tables.

- **One place per subject.** What belongs together stays in one list: a pending invitation is a row beside the members, not another tab, because people miss what a tab hides.
- **A list before a table.** Use a table only when people compare several columns.
- **State in plain words, under the name**: "Invited, hasn't joined yet", not a `PENDING` badge. Color only for what needs action.
- **One main button per screen.** An action that solves a problem sits in the row that has it; the rest goes in the row menu.
- **Search and filters appear when the list outgrows the screen**, not before.

## Foundation

| Piece      | Choice                                                                                                      |
| ---------- | ----------------------------------------------------------------------------------------------------------- |
| Components | shadcn/ui, style `radix-vega`, base color `stone` (`apps/web/components.json`)                              |
| Styling    | Tailwind v4, configured only in `apps/web/app/globals.css`. There is no `tailwind.config.ts`                |
| Colors     | OKLCH values in CSS variables, one set in `:root` (light) and one in `.dark`                                |
| Font       | Geist, loaded in `apps/web/app/layout.tsx` as `--font-sans`. Headings use the same font by `--font-heading` |
| Icons      | Lucide                                                                                                      |

The palette is neutral with one accent: blue for primary actions. Everything else that has color carries a meaning (error, success, warning).

## Tokens

`globals.css` is the only source of values. Components name a role, never a color.

| Token                                                         | Use                                                            |
| ------------------------------------------------------------- | -------------------------------------------------------------- |
| `background` / `foreground`                                   | Page and body text                                             |
| `card`, `popover` (each with `-foreground`)                   | Raised surfaces; floating surfaces such as menus               |
| `primary` / `primary-foreground`                              | The main action and selected states                            |
| `primary-text`                                                | The accent as text: links. `text-primary` takes it             |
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

A color with no token gets one first, with its `-foreground` pair, in three places of `globals.css`: `:root`, `.dark` and `@theme inline`.

## Component rules

- Only semantic tokens. No hex, no `bg-blue-500`, no `text-black`: lint rejects them. One exception, inside `components/ui/`: the backdrop of a dialog or sheet uses `bg-black/50`, because `foreground` turns light in dark mode and would wash the page out instead of dimming it.
- `components/ui/` comes from the shadcn CLI. Add with `pnpm dlx shadcn@latest add <name>`, and run every shadcn command from `apps/web`; change looks through tokens, variants and `cn()`. Some files, such as `table.tsx`, already differ from the registry: read `add <name> --diff` before you overwrite one, or those changes are lost.
- Paid `@shadcnblocks` blocks need `SHADCNBLOCKS_API_KEY` in `apps/web/.env.local`, never in Vercel: only the shadcn CLI reads it. They go only in a private project made from Pareto, never in Pareto or another public repository, adapted or not: the [license](https://www.shadcnblocks.com/license) forbids it. A block can overwrite `components/ui/button.tsx`, so run `add` with `--dry-run` first.
- Where the shadcn skill (`.agents/skills/shadcn`) differs from this file or `docs/standards/`, the project wins: forms follow [frontend-ui.md](docs/standards/frontend-ui.md), not its `Field` components, and its steps to create a design system are for a new app, not this one.
- After `skills update`, put back the one local change of that skill: its `info` command ends in `-c "$(git rev-parse --show-toplevel)/apps/web"`. Without it the skill does not load from the root.
- Headings, links and lists get their base style from `globals.css`. `<p>` does not, on purpose: tooltips render a bare `<p>`, dark and in `text-xs`. Use `prose` for long text.
- Visible English text is in sentence case: navigation, buttons, labels, toasts. Proper nouns and acronyms keep their capitals, and text a user wrote is never changed.

Emails cannot read CSS variables, so they keep literal values in their own token files. See [integrations.md](docs/standards/integrations.md) and change them together with the brand.

## Rebrand

Everything is changed once, in code. The pages and the emails read the first row from the same file. The production build on Vercel fails while the name, the support email, the logo, the favicon, the share image or the email logo is still the one of the template.

| What                                    | Where                                                                                                                                                                                     |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App name, support email, postal address | `supabase/functions/_shared/brand.ts`. `brand.test.ts` refuses an empty name, one over 100 characters and an invalid support email. An empty postal address leaves it out of the emails   |
| Primary color                           | `--primary`, `--primary-foreground` and `--primary-text`, light and dark, in `globals.css`. Also `--sidebar-primary` and `--chart-*`                                                      |
| Roundness                               | `--radius` in `globals.css`                                                                                                                                                               |
| Font                                    | The `next/font/google` import in `apps/web/app/layout.tsx`. Keep the variable name `--font-sans`                                                                                          |
| Logo in the app                         | The SVG in `apps/web/components/app-logo.tsx`                                                                                                                                             |
| Favicon and share images                | `favicon.ico` and `opengraph-image.png` in `apps/web/app/`. A PNG inside the `.ico` needs an alpha channel (RGBA), or the build fails                                                     |
| Email logo                              | `apps/web/public/email-logo.png`, named in `brand.ts`. A PNG with its own background, because mail clients do not render SVG and a dark mark on a transparent PNG disappears in dark mode |
| Email font                              | `apps/web/public/email-font.woff2` and `EMAIL_FONT` in `supabase/functions/_shared/email-styles.ts`                                                                                       |
| Email colors                            | `supabase/functions/_shared/email-styles.ts`                                                                                                                                              |
| Site description                        | `description` in `apps/web/app/layout.tsx`                                                                                                                                                |

Leave `background`, `card`, `muted`, `border` and the status colors alone unless the brand really needs it: they work with any accent. After you change a color, `theme-tokens.test.ts` fails when a text has a contrast below 4.5:1 in either theme.

To start from another preset, design it at [ui.shadcn.com/create](https://ui.shadcn.com/create), paste its tokens into `globals.css` and set `style` in `components.json`.
