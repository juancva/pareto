import type { SupabaseClient } from "@supabase/supabase-js";

export async function publishedVersions(admin: SupabaseClient) {
  const { data, error } = await admin
    .from("legal_pages")
    .select("slug, version")
    .eq("is_published", true)
    .order("slug");
  if (error) throw new Error(`could not read the legal pages: ${error.message}`);
  return data;
}

export async function consentsOf(admin: SupabaseClient, userId: string) {
  const { data, error } = await admin
    .from("user_consents")
    .select("slug, version")
    .eq("user_id", userId)
    .order("slug");
  if (error) throw new Error(`could not read the consents: ${error.message}`);
  return data;
}
