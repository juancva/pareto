import type { Metadata } from "next";
import { ACCOUNT_TAB_LABELS, DEFAULT_ACCOUNT_TAB, isAccountTab } from "@/lib/routes";
import { AccountRoutePage } from "@/components/account/account-route-page";

/**
 * Portal twin of the area-relative Account route (admin twin: admin/account/[[...tab]]/page.tsx).
 * Renders AccountSettingsView so the user stays in the portal shell; only metadata differs
 * across twins. Do NOT merge the twins: nav link resolution lives in useNavState, not here.
 * Auth gate: inherited from the (app) layout's requireActiveUser().
 * Pattern: .claude/skills/project-standards/reference/frontend-ui.md (Pattern 5).
 */

const BASE_PATH = "/portal/account";

interface PageProps {
  params: Promise<{ tab?: string[] }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { tab } = await params;
  const t = tab?.[0];
  const label =
    t && isAccountTab(t) ? ACCOUNT_TAB_LABELS[t] : ACCOUNT_TAB_LABELS[DEFAULT_ACCOUNT_TAB];
  const description =
    "Manage your account: update your profile, security settings, and appearance preferences.";
  return {
    title: `Account – ${label}`,
    description,
    openGraph: { title: `Account – ${label}`, description },
  };
}

export default async function PortalAccountPage({ params }: PageProps) {
  const { tab } = await params;
  return AccountRoutePage({ tab, basePath: BASE_PATH });
}
