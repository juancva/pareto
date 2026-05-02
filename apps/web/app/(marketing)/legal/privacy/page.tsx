import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { HtmlRenderer } from "@/components/html-renderer";
import { env } from "@/lib/env";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "Learn how this application collects, uses, and protects your data.",
};

export default async function PrivacyPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_legal_page", { p_slug: "privacy" });

  const page = data as { title: string; content_html: string; updated_at: string } | null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "Privacy Policy",
    url: `${env.NEXT_PUBLIC_SITE_URL}/legal/privacy`,
    description: "Learn how this application collects, uses, and protects your data.",
    inLanguage: "en",
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {page?.content_html ? (
        <HtmlRenderer html={page.content_html} />
      ) : (
        <div className="text-muted-foreground py-24 text-center text-sm">
          Privacy Policy not published yet.
        </div>
      )}
    </>
  );
}
