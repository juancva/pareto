import { useQuery } from "@tanstack/react-query";
import { createClient } from "@blueprint/db";
import { toAppError } from "@blueprint/db/errors";

import { adminKeys } from "./query-keys/admin";
import { CACHE_TIERS } from "./query-config";

export type AdminUser = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  appRole: string;
  avatarUrl: string | null;
  createdAt: string;
};

export type AdminUsersResponse = {
  data: AdminUser[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

interface AdminUsersFilters {
  page?: number;
  pageSize?: number;
  [key: string]: unknown;
}

// Wire shape returned by the get_admin_users RPC. Postgres row_to_json
// preserves column names verbatim, so the server side is snake_case.
// We translate once here so consumers can use camelCase everywhere.
type RawAdminUser = {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  app_role: string;
  avatar_url: string | null;
  created_at: string;
};

type RawAdminUsersResponse = {
  data: RawAdminUser[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
};

export function useAdminUsers(filters?: AdminUsersFilters) {
  return useQuery({
    queryKey: adminKeys.users(filters),
    queryFn: async (): Promise<AdminUsersResponse> => {
      // Per-call client: on web (Fluid Compute) each request needs fresh cookies;
      // on mobile, @blueprint/db returns a singleton internally, so no extra cost.
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_admin_users", {
        p_page: filters?.page ?? 1,
        p_page_size: filters?.pageSize ?? 20,
      });

      if (error) throw toAppError(error);

      const raw = (data ?? { data: [], total: 0, page: 1, page_size: 20, total_pages: 0 }) as RawAdminUsersResponse;
      return {
        data: (raw.data ?? []).map((u) => ({
          id: u.id,
          email: u.email,
          firstName: u.first_name,
          lastName: u.last_name,
          appRole: u.app_role,
          avatarUrl: u.avatar_url,
          createdAt: u.created_at,
        })),
        total: raw.total,
        page: raw.page,
        pageSize: raw.page_size,
        totalPages: raw.total_pages,
      };
    },
    staleTime: CACHE_TIERS.FRESH,
  });
}
