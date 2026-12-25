# Canonical modules

Before you build a list, feed, form, dialog or detail view, open the module below that does the same job and build yours by analogy. Read the current code, not a memory of it.

These are examples, not rules. If none fits, or one looks wrong for your case, say so or ask instead of forcing it. In a review, "does not look like the example" is a suggestion; a wrong response envelope or a filter outside RLS is a defect.

| You build                            | Imitate              | Start at                                                                                                                                                                                                         |
| ------------------------------------ | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Table with pages ("page X of Y")     | Admin users          | `apps/web/components/admin/admin-users-table.tsx`, `packages/hooks/src/queries/admin-users.ts`, RPC `get_admin_users`                                                                                            |
| List inside an organization          | Organization members | `apps/web/app/(app)/portal/o/[organizationId]/organization/page.tsx`, `apps/web/components/organizations/members-table.tsx`, `packages/hooks/src/queries/organization-people.ts`, RPC `get_organization_members` |
| Endless feed with a cursor           | Admin audit logs     | `apps/web/components/admin/audit-log/paged-rows.tsx`, `apps/web/lib/data-table/use-cursor-pages.ts`, `packages/hooks/src/queries/admin-audit-logs.ts`, RPC `get_admin_audit_logs`                                |
| Search over user text                | Admin users          | `apps/web/components/data-table/search-input.tsx` and the search block of `get_admin_users`                                                                                                                      |
| Form where users edit their own data | Profile form         | `apps/web/components/account/profile-form.tsx`                                                                                                                                                                   |
| Image or file upload                 | Avatar               | `apps/web/components/admin/avatar-uploader.tsx`, `packages/storage/src/avatar.ts`                                                                                                                                |
| Settings with tabs                   | Account              | `apps/web/components/account/account-route-page.tsx`, `account-tabs.tsx` and `account-page-skeleton.tsx` beside it, on `apps/web/components/route-tabs.tsx`                                                      |
| Admin edit dialog                    | Edit user            | `apps/web/components/admin/edit-user-dialog.tsx`, with its schema in `packages/validators`                                                                                                                       |
| Detail of one record                 | Audit log detail     | `apps/web/components/admin/audit-log/detail-sheet.tsx`                                                                                                                                                           |
| Live data in a Client Component      | Sidebar user         | Cache seeded in `apps/web/app/(app)/layout.tsx`, read in `apps/web/components/nav-user.tsx`                                                                                                                      |
| Live data in a server-only page      | Legal pages          | `apps/web/app/legal/layout.tsx`, `apps/web/lib/legal/get-legal-page.ts`, `apps/web/lib/actions/admin/upsert-legal-page.ts`                                                                                       |
| Dashboard with metrics               | None yet             | `dashboard-home.tsx` is a placeholder. Ask before you invent a pattern                                                                                                                                           |

## Before you copy

- **Profile form does not use React Hook Form**, because it has to keep the user's typing while the server value changes. Do not take it as a ban: a plain form uses React Hook Form.
- **Uploads wait for Save.** Choosing a file only previews it; the bytes and the row are written together on Save. Each upload is a new file, and the old one is removed only after the row points at the new one, so a save that fails changes nothing. `isPending` of the mutation does not cover the upload: keep your own saving flag.
- **Live data uses one of the two mechanisms, never both.** In the server-only one, the action must call `updateTag`: `revalidateTag` serves the old page to the refresh.
- **Changing the email or password asks for the current password** first, and a password change closes the other sessions.

The pieces have their own rules: envelopes and realtime in [supabase-rpc-rls.md](supabase-rpc-rls.md), search and cursors in [database.md](database.md), queries in [data-fetching.md](data-fetching.md), tables and forms in [frontend-ui.md](frontend-ui.md).

When a better module appears, or fills the dashboard gap, change this table in the same commit.
