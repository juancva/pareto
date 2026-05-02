import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { HtmlRenderer } from "@/components/html-renderer";
import { env } from "@/lib/env";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Review the terms and conditions for using this application.",
};

export default async function TermsPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_legal_page", { p_slug: "terms" });

  const page = data as { title: string; content_html: string; updated_at: string } | null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "Terms of Service",
    url: `${env.NEXT_PUBLIC_SITE_URL}/legal/terms`,
    description: "Review the terms and conditions for using this application.",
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
          Terms of Service not published yet.
        </div>
      )}
    </>
  );
}
