import "server-only";

import type { JwtPayload } from "@supabase/supabase-js";
import type { DbClient } from "@repo/db/types";

export async function readOAuthClaims(supabase: DbClient): Promise<JwtPayload | null> {
  const { data, error } = await supabase.auth.getClaims();
  if (error) throw error;
  const cameFromProvider = data?.claims.amr?.some(
    (entry) => (typeof entry === "string" ? entry : entry.method) === "oauth",
  );
  return data && cameFromProvider ? data.claims : null;
}
