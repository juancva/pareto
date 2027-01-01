export const RAW_ADMIN_USER = {
  public_id: "user_7YWHMfk9JZe1LMQ5",
  id: "user-111",
  email: "elena.reyes@example.test",
  first_name: "Elena",
  last_name: "Reyes",
  avatar_url: null,
  app_role: "standard",
  is_active: true,
  created_at: "2025-02-01T00:00:00Z",
  updated_at: "2025-02-02T00:00:00Z",
  deactivated_at: null,
  last_sign_in_at: null,
  last_active_at: null,
};

export const rawUsersPage = (rows: unknown[], total = rows.length) => ({
  data: { data: rows, total, page: 1, page_size: 10, total_pages: Math.ceil(total / 10) },
  error: null,
});

export const RAW_APP_INVITATION = {
  id: "invitation-1",
  email: "pending@example.test",
  first_name: null,
  last_name: null,
  app_role: "standard",
  expires_at: "2099-01-01T12:00:00Z",
  created_at: "2026-12-25T12:00:00Z",
  is_usable: true,
};

type Rpc = (name: string, args?: object) => unknown;

export const withOnePendingInvitation =
  (rpc: Rpc): Rpc =>
  (name, args) =>
    name === "get_app_invitations"
      ? Promise.resolve(rawUsersPage([RAW_APP_INVITATION]))
      : rpc(name, args);
