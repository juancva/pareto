import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { LEGAL_SLUGS, legalPath } from "@/lib/legal/legal-pages";

const baseUrl = env.NEXT_PUBLIC_SITE_URL;

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: baseUrl, changeFrequency: "monthly", priority: 1 },
    ...LEGAL_SLUGS.map((slug) => ({
      url: new URL(legalPath(slug), baseUrl).href,
      changeFrequency: "yearly" as const,
      priority: 0.3,
    })),
  ];
}
