// No "use client" directive: this module is imported by both the client hook
// (use-legal-pages.ts) AND Server Components that prefetch initialData (the
// admin settings page). Exports from a "use client" module become client
// references and throw when called server-side, so the DTO mapper must live
// in a server-safe module to be reusable on both sides.

/** Raw shape from get_all_legal_pages / get_legal_page RPC (snake_case). */
export interface LegalPageRaw {
  slug: string;
  title: string;
  content_html: string;
  is_published: boolean;
  published_at: string | null;
  updated_at: string;
  updated_by: string | null;
  updated_by_name?: string | null;
}

/** Camel-cased DTO consumed by the UI. */
export interface LegalPage {
  slug: string;
  title: string;
  contentHtml: string;
  isPublished: boolean;
  publishedAt: string | null;
  updatedAt: string;
  updatedBy: string | null;
  updatedByName?: string | null;
}

export function toLegalPage(raw: LegalPageRaw): LegalPage {
  return {
    slug: raw.slug,
    title: raw.title,
    contentHtml: raw.content_html,
    isPublished: raw.is_published,
    publishedAt: raw.published_at,
    updatedAt: raw.updated_at,
    updatedBy: raw.updated_by,
    updatedByName: raw.updated_by_name,
  };
}

/** Map a raw RPC array (or null) to the camel-cased DTO. Use this for SSR
 *  initialData so it matches the shape the queryFn produces on refetch. */
export function mapLegalPages(rows: LegalPageRaw[] | null | undefined): LegalPage[] {
  return (rows ?? []).map(toLegalPage);
}
