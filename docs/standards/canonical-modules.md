# Canonical modules

Before you build one of these, open the module that does the same job and build yours by analogy. They are examples, not rules: if none fits, say so instead of forcing it. In a review, "does not look like the example" is a suggestion.

| You build                            | Imitate              | Start at                                                                                                                                                                                                         |
| ------------------------------------ | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Table with pages, with search        | Admin users          | `apps/web/components/admin/admin-users-table.tsx`, `apps/web/components/data-table/search-input.tsx`, `packages/hooks/src/queries/admin-users.ts`, RPC `get_admin_users`                                         |
| List inside an organization          | Organization members | `apps/web/app/(app)/portal/o/[organizationId]/organization/page.tsx`, `apps/web/components/organizations/members-table.tsx`, `packages/hooks/src/queries/organization-people.ts`, RPC `get_organization_members` |
| Endless feed with a cursor           | Admin audit logs     | `apps/web/components/admin/audit-log/paged-rows.tsx`, `apps/web/lib/data-table/use-cursor-pages.ts`, `packages/hooks/src/queries/admin-audit-logs.ts`, RPC `get_admin_audit_logs`                                |
| Form where users edit their own data | Profile form         | `apps/web/components/account/profile-form.tsx`                                                                                                                                                                   |
| Private file upload                  | None on a screen yet | `uploadFile` and `deleteFile` in `packages/storage/src/file.ts`, which already store, check and delete the file                                                                                                  |
| Public image upload                  | Avatar               | `apps/web/components/avatar-uploader.tsx`, `packages/storage/src/avatar.ts`                                                                                                                                      |
| Settings with tabs                   | Account              | `apps/web/components/account/account-route-page.tsx`, with `account-tabs.tsx` and `account-page-skeleton.tsx` beside it, on `apps/web/components/route-tabs.tsx`                                                 |
| Admin edit dialog                    | Edit user            | `apps/web/components/admin/edit-user-dialog.tsx`, with its schema in `packages/validators`                                                                                                                       |
| Detail of one record                 | Audit log detail     | `apps/web/components/admin/audit-log/detail-sheet.tsx`                                                                                                                                                           |
| Live data in a Client Component      | Sidebar user         | Cache seeded in `apps/web/app/(app)/layout.tsx`, read in `apps/web/components/nav-user.tsx`                                                                                                                      |
| Live data in a server-only page      | Legal pages          | `apps/web/lib/legal/get-legal-page.ts` with `readForServerPage`, `apps/web/lib/actions/admin/upsert-legal-page.ts`                                                                                               |
| Dashboard with metrics               | None yet             | `dashboard-home.tsx` is a placeholder. Ask before you invent a pattern                                                                                                                                           |

## Before you copy

- **The profile form does not use React Hook Form**, because it has to keep what the person types while the server value changes. A plain form does use it.
- **Uploads wait for Save.** Choosing a file only previews it. Each upload is a new file, and the old one is removed only after the row points at the new one, so a save that fails changes nothing. `isPending` of the mutation does not cover the upload: keep your own saving flag.
- **Live data uses one of the two mechanisms, never both.** In the server-only one, the action must call `updateTag`: `revalidateTag` serves the old page to the refresh.
- **Changing the email or password asks for the current password** first, and a password change closes the other sessions.

When a better module appears, change this table in the same commit.
