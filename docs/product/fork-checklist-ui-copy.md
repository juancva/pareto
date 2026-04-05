---
ID: PROD-FORK-UI
TITLE: Fork checklist — UI copy and capitalization
AI_CONTEXT: Load when forking Blueprint and deciding how human-visible English strings should be capitalized (nav, titles, buttons). Links to agent-os standard; records team choice for the fork.
DEPENDENCIES:
  - ../../agent-os/standards/frontend/ui-text-capitalization.md
TECH: [domain, nextjs]
---

# Fork checklist: UI copy and capitalization

Blueprint ships with **sentence case** everywhere (nav, `h1`, `metadata.title`, buttons). Before you ship a fork, pick **one** convention and apply it consistently. The machine-readable rules live in **`agent-os/standards/frontend/ui-text-capitalization.md`**.

## Options

| Option                                          | What you do                                                                       | Pros                                                                           | Cons                                                             |
| ----------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| **A — Sentence everywhere** (Blueprint default) | First word + proper nouns only                                                    | One rule; matches Material Design 3 / Fluent; less visual noise on long labels | Can feel “soft” if stakeholders expect “enterprise” nav          |
| **B — Hybrid**                                  | Title Case for **nav + page titles**; sentence for **buttons, body, form labels** | Stronger hierarchy at top level; familiar in some B2B products                 | Two rules; easy to drift (buttons vs links)                      |
| **C — Title Case everywhere**                   | Capitalize Major Words in UI strings                                              | Very uniform “headline” look                                                   | Awkward on long buttons and sentences; not recommended for forms |

## Decision

- [ ] We adopt option: **A** / **B** / **C** (circle one)
- [ ] We updated visible strings in the fork to match
- [ ] We updated `agent-os/standards/frontend/ui-text-capitalization.md` (or a fork-local doc) if our default differs from Blueprint

## Notes

- **Marketing vs app:** If marketing pages use Title Case and the product uses sentence case, document that split (two surfaces, two rules) so contributors do not “fix” marketing in the app shell.
- **i18n:** English defaults follow this checklist; other locales follow native typography norms.

## shadcnblocks Pro license

Blueprint uses shadcnblocks as a Tier 1 component source. The Pro license ($149 one-time) is personal and non-transferable.

When forking:

- [ ] Obtain your own Pro license at shadcnblocks.com if you intend to install Pro blocks
- [ ] Add your own `SHADCNBLOCKS_API_KEY` to `.env.local`
- [ ] The `components.json` registry config (`@shadcnblocks` entry) is already in the template — it will work once you supply your own key
- [ ] Free blocks (98 available) do not require a license or API key

If you do not need shadcnblocks blocks, you can remove the `@shadcnblocks` registry entry from `components.json`. The rest of the design system (shadcn/ui, Supabase UI) is fully MIT-licensed.

## See also

- `agent-os/standards/frontend/ui-text-capitalization.md`
- `agent-os/standards/global/naming-conventions.md` → UI copy (admin screens)
- `~/.claude/docs/shadcnblocks-reference.md` → full block catalog and setup
