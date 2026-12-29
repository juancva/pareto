# Canonical modules

Before you build one of these, open the module that does the same job and build yours by analogy. They are examples, not rules: if none fits, say so instead of forcing it. In a review, "does not look like the example" is a suggestion.

| You build                            | Imitate              | Start at                                                                                             |
| ------------------------------------ | -------------------- | ---------------------------------------------------------------------------------------------------- |
| Table with pages, with search        | Admin users          | `apps/web/components/admin/admin-users-table.tsx`, RPC `get_admin_users`                             |
| List inside an organization          | Organization members | `apps/web/app/(app)/portal/o/[organizationId]/organization/page.tsx`, RPC `get_organization_members` |
| Endless feed with a cursor           | Admin audit logs     | `apps/web/components/admin/audit-log/paged-rows.tsx`, RPC `get_admin_audit_logs`                     |
| Form where users edit their own data | Profile form         | `apps/web/components/account/profile-form.tsx`                                                       |
| Private file upload                  | None on a screen yet | `uploadFile` and `deleteFile` in `packages/storage/src/file.ts`                                      |
| Public image upload                  | Avatar               | `apps/web/components/avatar-uploader.tsx`                                                            |
| Settings with tabs                   | Account              | `apps/web/components/account/account-route-page.tsx`                                                 |
| Admin edit dialog                    | Edit user            | `apps/web/components/admin/edit-user-dialog.tsx`                                                     |
| Detail of one record                 | Audit log detail     | `apps/web/components/admin/audit-log/detail-sheet.tsx`                                               |
| Live data in a Client Component      | Sidebar user         | `apps/web/components/nav-user.tsx`, seeded in `apps/web/app/(app)/layout.tsx`                        |
| Live data in a server-only page      | Legal pages          | `apps/web/lib/legal/get-legal-page.ts`                                                               |
| Dashboard with metrics               | None yet             | `dashboard-home.tsx` is a placeholder. Ask before you invent a pattern                               |

## Before you copy

- **The profile form does not use React Hook Form**, because it has to keep what the person types while the server value changes. A plain form does use it.
- **Uploads wait for Save.** Choosing a file only previews it. Each upload is a new file, and the old one is removed only after the row points at the new one, so a save that fails changes nothing. `isPending` of the mutation does not cover the upload: keep your own saving flag.

When a better module appears, change this table in the same commit.
