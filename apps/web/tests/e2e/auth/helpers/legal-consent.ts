import type { SupabaseClient } from "@supabase/supabase-js";

export async function publishedVersions(admin: SupabaseClient) {
  const { data, error } = await admin.from("legal_pages").select("slug, version");
  if (error) throw new Error(`could not read the legal pages: ${error.message}`);
  const versionOf = (slug: string) => String(data.find((page) => page.slug === slug)?.version);
  return [
    { document_type: "privacy_policy", document_version: versionOf("privacy") },
    { document_type: "terms_of_service", document_version: versionOf("terms") },
  ];
}

export async function consentsOf(admin: SupabaseClient, userId: string) {
  const { data, error } = await admin
    .from("user_consents")
    .select("document_type, document_version")
    .eq("user_id", userId)
    .order("document_type");
  if (error) throw new Error(`could not read the consents: ${error.message}`);
  return data;
}
