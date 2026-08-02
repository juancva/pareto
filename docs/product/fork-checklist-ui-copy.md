---
ID: PROD-FORK-UI
TITLE: Fork checklist — UI copy and capitalization
AI_CONTEXT: Load when forking Pareto and deciding how human-visible English strings should be capitalized (nav, titles, buttons). Links to the project-standards skill (frontend-ui reference) standard; records team choice for the fork.
DEPENDENCIES:
  - .claude/skills/project-standards/reference/frontend-ui.md
TECH: [domain, nextjs]
---

# Fork checklist: UI copy and capitalization

Pareto ships with **sentence case** everywhere (nav, `h1`, `metadata.title`, buttons). Before you ship a fork, pick **one** convention and apply it consistently. The machine-readable rules live in **`.claude/skills/project-standards/reference/frontend-ui.md`**.

## Options

| Option                                          | What you do                                                                       | Pros                                                                           | Cons                                                             |
| ----------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| **A — Sentence everywhere** (Pareto default) | First word + proper nouns only                                                    | One rule; matches Material Design 3 / Fluent; less visual noise on long labels | Can feel “soft” if stakeholders expect “enterprise” nav          |
| **B — Hybrid**                                  | Title Case for **nav + page titles**; sentence for **buttons, body, form labels** | Stronger hierarchy at top level; familiar in some B2B products                 | Two rules; easy to drift (buttons vs links)                      |
| **C — Title Case everywhere**                   | Capitalize Major Words in UI strings                                              | Very uniform “headline” look                                                   | Awkward on long buttons and sentences; not recommended for forms |

## Decision

- [ ] We adopt option: **A** / **B** / **C** (circle one)
- [ ] We updated visible strings in the fork to match
- [ ] We updated `.claude/skills/project-standards/reference/frontend-ui.md` (or a fork-local doc) if our default differs from Pareto

## Notes

- **Marketing vs app:** If marketing pages use Title Case and the product uses sentence case, document that split (two surfaces, two rules) so contributors do not “fix” marketing in the app shell.
- **i18n:** English defaults follow this checklist; other locales follow native typography norms.

## shadcnblocks Pro license

Pareto uses shadcnblocks as a Tier 1 component source. The Pro license ($149 one-time) is personal and non-transferable.

When forking:

- [ ] Obtain your own Pro license at shadcnblocks.com if you intend to install Pro blocks
- [ ] Add your own `SHADCNBLOCKS_API_KEY` to `.env.local`
- [ ] The `components.json` registry config (`@shadcnblocks` entry) is already in the template — it will work once you supply your own key
- [ ] Free blocks (98 available) do not require a license or API key

If you do not need shadcnblocks blocks, you can remove the `@shadcnblocks` registry entry from `components.json`. The rest of the design system (shadcn/ui, Supabase UI) is fully MIT-licensed.

## Marketing pages: wiring stubs

Pareto ships 5 marketing pages (`/features`, `/pricing`, `/docs`, `/changelog`, `/support`) with placeholder copy and explicit stubs for items forks must connect:

### Support form (`components/marketing/support-form.tsx`)

The "Submit a request" form (`help4` block) is not wired to a backend. `onSubmit` shows a `sonner` toast informing the user it is a placeholder.

- [ ] Replace the `handleSubmit` stub in `support-form.tsx` with your handler (Edge Function, Resend, GitHub Issues API, etc.)
- [ ] Remove the TODO comment once wired

### Community channel links (`lib/marketing/site-config.ts`)

`MARKETING_SUPPORT_CHANNELS` ships with three placeholder URLs marked `disabled: true`:

- `discord.href` — replace with your Discord server invite URL
- `githubDiscussions.href` — replace with your GitHub Discussions URL
- `githubIssues.href` — replace with your GitHub Issues URL
- [ ] Update all three `href` values and set `disabled: false` once the channels exist

### Pricing tiers (`components/marketing/pricing28.tsx`)

Ships with 3 generic placeholder tiers (Free / Pro / Enterprise) and NO real prices or feature counts.

- [ ] Replace tier names, prices, and feature lists with your actual pricing
- [ ] Remove the disclaimer paragraph at the bottom of the pricing section

### robots: noindex

All 5 marketing pages ship with `robots: { index: false, follow: false }`. They will not be indexed until you personalize them.

- [ ] Remove `robots: { index: false, follow: false }` from each page's `metadata` export after personalizing the copy

## See also

- `.claude/skills/project-standards/reference/frontend-ui.md`
- `~/.agents/skills/standards/reference/code-quality.md` → UI copy (admin screens)
- `~/.agents/docs/shadcnblocks-reference.md` → full block catalog and setup
