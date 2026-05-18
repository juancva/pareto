# Standards for Legal Pages Editor

## Database

- `database/audit-fields` — 6 audit columns + set_updated_at trigger
- `database/function-security` — SET search_path, SECURITY DEFINER, REVOKE PUBLIC
- `database/column-ordering` — PK > identity > status > optional > lifecycle > audit
- `database/soft-deletes` — deleted_at pattern
- `database/naming-data-model` — plural snake*case, p* params, verb_noun functions
- `database/migration-safety` — 14-digit UTC timestamp, risk classification (SAFE)
- `database/validation-defense-in-depth` — CHECK constraint + RLS + Zod

## Supabase

- `supabase/rpc-first` — all data access via RPCs
- `supabase/session-proxy-pattern` — PUBLIC_ROUTES for /terms, /privacy

## React Query

- `react-query/query-key-factory` — legalKeys factory
- `react-query/mutation-validation` — Zod schema for upsert input

## Frontend

- `frontend/form-patterns` — react-hook-form + Zod
- `frontend/async-ui-states` — loading/error/empty/success
- `frontend/content-area-layout` — Card sections, gap-6 tabs
- `frontend/modal-sheet-drawer-patterns` — Preview dialog
- `frontend/seo-basics` — metadata for public pages
- `frontend/admin-ui-patterns` — Settings tabs pattern
