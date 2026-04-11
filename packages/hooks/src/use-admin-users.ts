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
  page_size: number;
  total_pages: number;
};

interface AdminUsersFilters {
  page?: number;
  pageSize?: number;
  [key: string]: unknown;
}

export function useAdminUsers(filters?: AdminUsersFilters) {
  return useQuery({
    queryKey: adminKeys.users(filters),
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_admin_users", {
        p_page: filters?.page ?? 1,
        p_page_size: filters?.pageSize ?? 20,
      });

      if (error) throw toAppError(error);
      return data as unknown as AdminUsersResponse;
    },
    staleTime: CACHE_TIERS.FRESH,
  });
}
