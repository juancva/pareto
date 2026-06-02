import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FileText } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { HtmlRenderer } from "@/components/html-renderer";
import { LastUpdatedCaption } from "@/components/last-updated-caption";
import { toLegalPage } from "@pareto/hooks";
import type { LegalPageRaw } from "@pareto/hooks";

const VALID_SLUGS = ["terms", "privacy"] as const;
type LegalSlug = (typeof VALID_SLUGS)[number];

const SLUG_META: Record<LegalSlug, { title: string; description: string }> = {
  terms: {
    title: "Terms of Service",
    description: "Terms of service for using this application.",
  },
  privacy: {
    title: "Privacy Policy",
    description: "Learn how we collect, use, and protect your personal data.",
  },
};

function isValidSlug(slug: string): slug is LegalSlug {
  return (VALID_SLUGS as readonly string[]).includes(slug);
}

export async function generateStaticParams() {
  return VALID_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (!isValidSlug(slug)) return {};
  const meta = SLUG_META[slug];
  return {
    title: meta.title,
    description: meta.description,
    alternates: { canonical: `/legal/${slug}` },
    openGraph: {
      title: meta.title,
      description: meta.description,
    },
  };
}

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isValidSlug(slug)) notFound();

  const supabase = await createClient();
  const { data } = await supabase.rpc("get_legal_page", { p_slug: slug });

  // Pure RSC — no HydrationBoundary needed (static via generateStaticParams).
  // entity-hook-ssot: bypass — RSC static fetch; mobile uses useLegalPages() hook.
  const page = data ? toLegalPage(data as LegalPageRaw) : null;

  if (!page) {
    return (
      <>
        <h1>{SLUG_META[slug].title}</h1>
        <div className="border-border bg-muted/30 mt-6 flex flex-col items-center gap-3 rounded-lg border border-dashed px-6 py-16 text-center">
          <div className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-full">
            <FileText className="size-6" aria-hidden="true" />
          </div>
          <p className="text-foreground text-sm font-medium">Not published yet</p>
          <p className="text-muted-foreground max-w-sm text-sm">
            This page has not been published yet. Please check back later.
          </p>
        </div>
      </>
    );
  }

  return (
    <>
      <h1>{page.title}</h1>
      <LastUpdatedCaption
        updatedAt={page.updatedAt}
        showBy={false}
        layout="public"
        mode="absolute"
        absolutePreset="dateLong"
        showIcon={false}
        className="text-sm"
      />
      <HtmlRenderer html={page.contentHtml} className="mt-6" />
    </>
  );
}
