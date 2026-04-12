import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { HtmlRenderer } from "@/components/html-renderer";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "Learn how this application collects, uses, and protects your data.",
};

export default async function PrivacyPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("legal_pages")
    .select("title, content_html, updated_at")
    .eq("slug", "privacy")
    .eq("is_published", true)
    .maybeSingle();

  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      {data?.content_html ? (
        <HtmlRenderer html={data.content_html} />
      ) : (
        <div className="text-muted-foreground py-24 text-center text-sm">
          Privacy Policy not published yet.
        </div>
      )}
    </div>
  );
}
