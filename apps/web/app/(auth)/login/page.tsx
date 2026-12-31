import type { Metadata } from "next";
import { LoginToggle } from "@/components/auth/login-toggle";
import { CONFIGURED_PROVIDERS } from "@/lib/auth/oauth-providers";
import { getShownVersions } from "@/lib/legal/published-documents";
import { brand } from "@/lib/brand";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";

export const metadata: Metadata = {
  title: "Login",
};

export default async function Page() {
  const { magicLinkEnabled } = await getPublicAppSettings();
  const shownVersions = CONFIGURED_PROVIDERS.length > 0 ? await getShownVersions() : null;

  return (
    <LoginToggle
      supportEmail={brand.supportEmail}
      magicLinkEnabled={magicLinkEnabled}
      shownVersions={shownVersions}
    />
  );
}
