import type { Database } from "./database.types";

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

export type ProfileDetail = Omit<
  ProfileRow,
  "created_by" | "updated_by" | "deleted_at" | "deleted_by"
> & {
  organization_name: string | null;
};
