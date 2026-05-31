# Inventory Drift Findings — 2026-05-19

## Summary

| File | Documented | Real | Ghosts | Missing | Path Errors | Priority |
|---|---|---|---|---|---|---|
| hooks.md | 21 | 21 | 4 | 2 | 0 | should-fix |
| components.md | ~141 | 142 | 0 | 13 | 13 | should-fix |
| db-functions.md | 44 | 58 | 0 | 7 (+2 stale shapes) | 0 | doc-critical |
| edge-functions.md | 5 | 5 | 0 | 0 | 0 | CLEAN |
| routes.md | ~15 | 18 | 0 | 3 | 0 | should-fix |
| triggers.md | 15 | 17 | 0 | 2 | 0 | should-fix |
| utilities.md | ~30 | 34+ | 1 | 4 | 0 | should-fix |
| test-coverage-matrix.md | 28 | 57 | 3 | 29 | 0 | nice-to-have |

## hooks.md

Ghost paths (files referenced as standalone but don't exist):
- `packages/hooks/src/use-realtime-app-settings.ts`
- `packages/hooks/src/use-realtime-legal-pages.ts`
- `apps/web/lib/hooks/use-realtime-admin-audit-logs.ts`
- `apps/web/lib/hooks/use-realtime-admin-users.ts`

Missing entries:
- `apps/web/lib/hooks/use-admin-update-user.ts`
- `apps/web/lib/hooks/use-scrolled.ts`

Duplicate: `use-notification-flags.ts` listed in both Universal AND Web-only sections.

## components.md

Path mismatches (docs say `components/<name>.tsx`, filesystem has `components/auth/<name>.tsx`):
auth-form-skeleton, auth-split-layout, login-form, sign-up-form, forgot-password-form, update-password-form, login-toggle, magic-link-form, oauth-buttons, password-field-group, password-input, password-strength-meter, password-requirements-checklist

Missing entries:
- `components/admin/avatar-uploader.tsx`
- `components/admin/edit-user-dialog.tsx`
- `components/admin/recovery-link-view.tsx`
- `components/admin/reset-password-dialog.tsx`
- `components/admin/settings-tabs/general-tab.tsx`
- `components/admin/settings-tabs/legal-tab.tsx`
- `components/admin/settings-tabs/notifications-tab.tsx`
- `components/auth/auth-form-error.tsx`
- `components/auth/nav-user-mobile.tsx`
- `components/auth/nav-user-profile.tsx`
- `components/dashboard/dashboard-home.tsx`
- `components/marketing/navbar.tsx`
- `components/providers/query-provider.tsx`

## db-functions.md

[doc-critical] STALE OUTPUT SHAPES:
- `get_app_settings`: docs show 3 columns; real function returns 5 (key, value, description, value_type, is_public)
- `get_public_app_settings`: same mismatch

Missing RPC function entries:
- `admin_update_user_profile`
- `assert_internal_role`
- `get_alert_email`
- `get_notification_flag`
- `get_notification_flags`
- `get_security_definer_grants`
- `update_notification_flag`

## edge-functions.md

CLEAN. All 5 documented (send-email, send-push, storage-confirm-file, storage-create-upload-url, storage-delete-file).

## routes.md

Missing entries:
- `/admin/dashboard` (app/(app)/admin/dashboard/page.tsx)
- `/admin` index (app/(app)/admin/page.tsx)
- `/portal/dashboard` (app/(app)/portal/dashboard/page.tsx)

## triggers.md

Missing entries:
- `set_updated_at` trigger on `push_tokens` table
- `set_updated_at` trigger on `user_files` table

## utilities.md

Ghost entry: `packages/validators/src/auth-schemas.ts` (already self-flagged as doc-critical in utilities.md)

Missing entries:
- `packages/validators/src/admin-schemas.ts`
- `packages/types/src/auth.ts`
- `packages/types/src/dto-tiers.ts`
- `packages/types/src/logging.ts`

## test-coverage-matrix.md

Documented: 28 | Real: 57 | Delta: 29 missing
Ghost entries: 3 (storage test paths changed)
Recommendation: full rebuild of test-coverage-matrix.md rather than line-by-line additions.

## Recommended fixes for Phase 3

Priority order:
1. [doc-critical] db-functions.md — fix stale output shapes (callers reading docs will expect wrong schema)
2. [doc-critical] utilities.md — remove ghost `auth-schemas.ts` entry
3. [doc-should-fix] components.md — fix 13 path mismatches (auth/ subdir)
4. [doc-should-fix] hooks.md — remove 4 ghost paths, add 2 missing entries, fix duplicate
5. [doc-should-fix] routes.md — add 3 missing routes
6. [doc-should-fix] triggers.md — add 2 missing trigger entries
7. [doc-should-fix] utilities.md — add 4 missing type/validator entries
8. [doc-should-fix] db-functions.md — add 7 missing RPC entries
9. [doc-nice-to-have] test-coverage-matrix.md — full rebuild
