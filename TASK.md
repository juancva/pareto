# Phase 14: File Management

## Worktree context

Branch: feat/phase-14-file-management
Base branch: dev
Repo root (for plan-status.yml): /Users/juancamilovasquezardila/code/blueprint
Plan file: /Users/juancamilovasquezardila/code/blueprint/agent-os/specs/blueprint-master/plan-status.yml

## Stack

Next.js 16.2.1, Supabase (auth, DB, Storage), React 19, Tailwind + shadcn/ui (radix-vega, OKLCH), TypeScript strict, pnpm

## Phase tasks

- 14A: Storage Infrastructure (files + temp buckets, RLS, user_files table) — builder
- 14B: Upload Server Actions + Client Hook — builder (depends on 14A)
- 14C: Upload UI Component (Design-First) — ui-builder (depends on 14B)

## Key decisions (from conversation + ADRs)

- ADR-0033: Private-by-default, entity-based bucket naming. Avatars already private.
- Bucket `files` (private, 50MB infra limit). Bucket `temp` (private, 50MB, staging area for unconfirmed uploads).
- Frontend limit: 10MB (configurable constant). Files >6MB: TUS documented as upgrade path but NOT included in boilerplate.
- One bucket with `is_confirmed` flag pattern (NOT two-bucket move). `move()` and `copy()` are intra-bucket only in Supabase.
- `user_files` tracking table: polymorphic entity_type/entity_id, is_confirmed default true.
- Signed upload URL pattern: Server Action creates URL + validates, client uploads with token. NOT direct SDK upload (avatar pattern is legacy exception).
- Never delete storage.objects via SQL (orphans S3 files). Always use Storage API `remove()`.
- Orphan cleanup: optional Edge Function + pg_cron (documented as extension point, not shipped in boilerplate base).
- Image compression: `browser-image-compression` (WebP, max 1MB, max 1920px). Only for image/\* MIME types.
- Design-first workflow required for upload UI: Supabase UI File Dropzone first.
- Existing patterns to follow: lib/storage/avatars.ts, lib/storage/constants.ts

## Files to read first

- lib/supabase/client.ts, lib/supabase/server.ts, lib/supabase/service.ts
- lib/storage/avatars.ts (existing upload pattern reference)
- lib/storage/avatars-server.ts, lib/storage/constants.ts
- docs/database/supabase-foundation.md (Section 9: Storage Architecture)
- docs/decisions/0033-private-default-storage-entity-naming.md
- supabase/config.toml (bucket seeding)

## Constraints

- Run quality gates before merging to dev: `npx tsc --noEmit && pnpm lint` (0 errors)
- Design-first for UI: /find-ui-components -> mockup -> approval -> implement
- One commit per plan task
- Never create a 5th Supabase client variant. Use the 4 in lib/supabase/.
- Update ADR-0033 Future Buckets table (documents -> files, add temp)
- Update supabase-foundation.md Section 9 with new buckets

## Success criteria

- `files` bucket (private, 50MB) + `temp` bucket (private, 50MB) created via SQL migration
- RLS policies: 4 per bucket with INSERT/UPDATE parity
- Buckets seeded in config.toml for local dev
- `user_files` table with audit fields, indexes, RLS
- Server Actions: createUploadUrl, confirmFileUpload, deleteFile
- Client hook: useFileUpload with image compression, progress, retry
- Upload UI component (design-first approved) with 4 async states
- ADR-0033 and supabase-foundation.md updated
- Build passes, lint passes, no TypeScript errors
