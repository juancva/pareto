---
paths:
  - "supabase/migrations/**"
---

# Post-Migration Documentation Sync

After creating or modifying files in `supabase/migrations/`, or running `supabase db push`/`supabase db reset` with new migrations:

## Mandatory actions

1. **app-snapshot.md** — Update Data Model section with new/changed tables, functions, triggers
2. **Technical inventory** — Add new functions to `docs/architecture/technical-inventory/db-functions.md`, triggers to `triggers.md`
3. **supabase-foundation.md** — If `docs/database/supabase-foundation.md` exists, update the relevant sections (extensions, tables, triggers, RPCs, RLS)
4. **`/update-docs`** — Run (or delegate to `doc-manager` if 3+ files changed) to catch anything missed

## Why this rule exists

Blueprint's app-snapshot said "No custom database tables yet" after 5 tables + triggers + RPCs were already shipped. This rule prevents documentation from falling behind database changes.

## Scope

Applies to all projects with Supabase (`supabase/` directory exists). Skip silently for non-Supabase projects.
