"use client";

import { FaFacebook, FaInstagram, FaLinkedin, FaTwitter } from "react-icons/fa";

import type { SocialPlatform } from "@/lib/marketing/site-config";

/**
 * Resolves a social platform key to its icon. Lives in a Client Component so
 * the icon element is constructed on the client side, keeping the RSC -> Client
 * boundary clean (no ReactElement literals built in `app/(marketing)/layout.tsx`).
 *
 * Adding a new platform to `MARKETING_SOCIAL_LINKS` without registering it here
 * is a TypeScript error: the `switch` is exhaustive over `SocialPlatform`.
 */
export function MarketingSocialIcon({
  platform,
}: {
  platform: SocialPlatform;
}): React.ReactElement {
  switch (platform) {
    case "instagram":
      return <FaInstagram className="size-5" />;
    case "facebook":
      return <FaFacebook className="size-5" />;
    case "twitter":
      return <FaTwitter className="size-5" />;
    case "linkedin":
      return <FaLinkedin className="size-5" />;
  }
}
