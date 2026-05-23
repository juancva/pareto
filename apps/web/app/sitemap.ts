import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

// NEXT_PUBLIC_SITE_URL is the SSoT (Zod-validated as a required URL at boot).
const baseUrl = env.NEXT_PUBLIC_SITE_URL;

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    // S6-F03: marketing/content routes prioritized over auth utilities.
    // Auth routes are utilities (low SEO value); legal pages are content forks
    // often customize. Lastmod is build-time `new Date()`; replace with git
    // commit timestamps once a CMS lands.
    { url: baseUrl, lastModified: new Date(), changeFrequency: "monthly", priority: 1 },
    {
      url: `${baseUrl}/legal/terms`,
      lastModified: new Date(),
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${baseUrl}/legal/privacy`,
      lastModified: new Date(),
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${baseUrl}/login`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.2,
    },
    {
      url: `${baseUrl}/sign-up`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.2,
    },
  ];
}
