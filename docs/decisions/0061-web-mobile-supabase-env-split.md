ID: ADR-0061
TITLE: Web and Mobile Supabase Env Split With Shared Project
AI_CONTEXT: Load when configuring Supabase env for Next.js and Expo, syncing keys between apps, or debugging mobile connectivity to local Supabase.
DEPENDENCIES:
  - ../architecture/mobile/expo-architecture.md
  - ../database/supabase-foundation.md
---

# 0061. Web and Mobile Supabase Env Split With Shared Project

**Date:** 2026-04-09
**Status:** superseded by 0137

## Context and Problem Statement

Next.js and Expo each load environment files only from their app directory (`apps/web` vs `apps/mobile`). The Supabase dashboard “Connect” snippets use different variable names (`NEXT_PUBLIC_*` vs `EXPO_PUBLIC_*`, and sometimes `EXPO_PUBLIC_SUPABASE_KEY` instead of a “publishable” name). Forks need one mental model: same Supabase project, two files, consistent key material. Physical devices cannot use `127.0.0.1` to reach a host-only local API without LAN IP or tunneling.

## Considered Options

- **Single root `.env.local` for both apps** — rejected: Next and Expo do not both read the repo root by default in this layout; fighting the frameworks increases onboarding errors.
- **Duplicate manual edits in `apps/web/.env.local` and `apps/mobile/.env.local`** — acceptable but error-prone when keys rotate.
- **Script-generated mobile env from web env** — chosen: `pnpm sync-env:mobile` copies URL + publishable key into `EXPO_PUBLIC_*`, documented alongside LAN guidance for device testing.

## Decision Outcome

**Chosen:** Keep **two env files** with **prefix-aligned semantics** (`NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` on web; `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` on mobile). Treat dashboard label `EXPO_PUBLIC_SUPABASE_KEY` as the same value as `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in this template. Provide **`pnpm sync-env:mobile`** (`scripts/sync-mobile-env.mjs`) to regenerate mobile from web after changes. Document that **physical devices** need the host **LAN IP** (or hosted Supabase) instead of `127.0.0.1` for local API.

### Consequences

- Onboarding stays aligned with framework defaults; fewer “why is my env undefined?” incidents.
- Key rotation requires re-running `sync-env:mobile` or editing both files when not using the script.
- Local device testing needs an explicit network decision (LAN IP vs simulator vs hosted), documented in `supabase-foundation` and `expo-architecture`.
