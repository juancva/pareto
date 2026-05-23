import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

const baseUrl = env.NEXT_PUBLIC_SITE_URL;

export default function robots(): MetadataRoute.Robots {
  return {
    // S6-F01: disallow auth-gated and internal API routes. Without this, search
    // engines + AI crawlers index `/admin/*`, `/portal/*`, `/api/*` and bot
    // traffic burns Vercel costs on routes that always 401. Every fork
    // inherits this default; forks adding new private route groups must update
    // this list.
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/admin/", "/portal/", "/api/"] },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
