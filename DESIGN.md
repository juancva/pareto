# Design

## Character

Simple enough for a person who never uses technical software. The reference is an everyday app, such as Todoist or Venmo, not a developer tool or an admin console. This covers every screen outside `/admin`, where the operator needs dense tables.

- **One place per subject.** What belongs together stays on one page: pending invitations are a tab beside the members, not another page.
- **A list before a table.** Use a table only when people compare several columns.
- **State in plain words, under the name**: "No longer works. Send it again.", not an `EXPIRED` badge. Color only for what needs action.
- **One main button per screen.** An action that solves a problem sits in the row that has it; the rest goes in the row menu.
- **Search and filters, where they exist, stay visible.**

## Voice

- **Plain, not technical**: "This person already has an account."
- **Calm, not alarming**: "Your account stays as it is."
- **Honest, not vague**: "You lose access immediately and cannot come back on your own."
- **Helpful, not blaming**: "Try another name or email, or clear the search."

## Foundation

The palette is neutral with one accent: blue for primary actions. Other colors carry a meaning.

shadcn has a token only for errors: success is ours, and warning is the amber of its [theming guide](https://ui.shadcn.com/docs/theming), brighter in dark so that it reads as text. On a surface, a warning is `bg-warning/15` with `text-warning-foreground`, or `text-warning` in dark.

## Tokens

A color with no token gets one first, with its `-foreground` pair, in three places of `globals.css`: `:root`, `.dark` and `@theme inline`.

## Component rules

- `components/ui/` comes from the shadcn CLI: run it from `apps/web`, because this project uses Radix. Some files, such as `table.tsx`, differ from the registry: read `add <name> --diff` before you overwrite one.
- Paid `@shadcnblocks` blocks go only in a private project, never in Pareto or a public repository, adapted or not: their license forbids it.
- After `skills update`, put back the one local change of that skill: its `info` command ends in `-c "$(git rev-parse --show-toplevel)/apps/web"`. Without it the skill does not load from the root.
- `<p>` has no base style in `globals.css` on purpose: tooltips render a bare `<p>`.
- A success toast only says what the screen does not show: an email sent, a save in an open form, or an action that leaves the page.
- Visible English text is in sentence case. Proper nouns and acronyms keep their capitals, and text a user wrote is never changed.

## Rebrand

| What                            | Where                                                                                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Name, support email and address | `supabase/functions/_shared/brand.ts`                                                                                                |
| Primary color                   | `--primary`, `--primary-foreground` and `--primary-text`, light and dark, in `globals.css`. Also `--sidebar-primary` and `--chart-*` |
| Roundness                       | `--radius` in `globals.css`                                                                                                          |
| Font                            | The `next/font/google` import in `apps/web/app/layout.tsx`. Keep the variable name `--font-sans`                                     |
| Logo in the app                 | The SVG in `apps/web/components/app-logo.tsx`                                                                                        |
| Favicon and share image         | `favicon.ico` (RGBA) and `opengraph-image.png` in `apps/web/app/`                                                                    |
| Email logo                      | `apps/web/public/email-logo.png`: a PNG with its own background, or a dark mark disappears in dark mode                              |
| Email font                      | `apps/web/public/email-font.woff2` and `EMAIL_FONT` in `supabase/functions/_shared/email-styles.ts`                                  |
| Email colors                    | `supabase/functions/_shared/email-styles.ts`                                                                                         |
| Site description                | `description` in `apps/web/app/layout.tsx`                                                                                           |

Leave `background`, `card`, `muted`, `border` and the status colors alone unless the brand really needs it: they work with any accent.
