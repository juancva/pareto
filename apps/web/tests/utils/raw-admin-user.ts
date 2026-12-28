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
