import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FileText } from "lucide-react";
import { HtmlRenderer } from "@/components/html-renderer";
import { LocalDate } from "@/components/viewer-time";
import { getLegalPage } from "@/lib/legal/get-legal-page";
import { findLegalSlug, LEGAL_PAGES, LEGAL_SLUGS, legalPath } from "@/lib/legal/legal-pages";

export async function generateStaticParams() {
  return LEGAL_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const slug = findLegalSlug((await params).slug);
  if (!slug) return {};
  const { title, publicDescription: description } = LEGAL_PAGES[slug];
  return {
    title,
    description,
    alternates: { canonical: legalPath(slug) },
    openGraph: { title, description },
  };
}

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const slug = findLegalSlug((await params).slug);
  if (!slug) notFound();

  const page = await getLegalPage(slug);

  if (!page) {
    return (
      <>
        <h1>{LEGAL_PAGES[slug].title}</h1>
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
      <p className="text-muted-foreground text-sm">
        Last updated: <LocalDate iso={page.updatedAt} />
      </p>
      <HtmlRenderer html={page.contentHtml} className="mt-6" />
    </>
  );
}
