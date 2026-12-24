import type { Metadata } from "next";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { LoginToggle } from "@/components/auth/login-toggle";
import { CONFIGURED_PROVIDERS } from "@/lib/auth/oauth-providers";
import { getShownVersions } from "@/lib/legal/published-documents";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";

export const metadata: Metadata = {
  title: "Login",
};

export default async function Page() {
  const { supportEmail, magicLinkEnabled } = await getPublicAppSettings();
  const shownVersions = CONFIGURED_PROVIDERS.length > 0 ? await getShownVersions() : null;

  return (
    <AuthSplitLayout>
      <LoginToggle
        supportEmail={supportEmail}
        magicLinkEnabled={magicLinkEnabled}
        shownVersions={shownVersions}
      />
    </AuthSplitLayout>
  );
}
