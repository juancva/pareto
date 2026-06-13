import type { Metadata } from "next";
import { ACCOUNT_TAB_LABELS, DEFAULT_ACCOUNT_TAB, isAccountTab } from "@/lib/routes";
import { AccountRoutePage } from "@/components/account/account-route-page";

/**
 * Admin twin of the area-relative Account route (portal twin: portal/account/[[...tab]]/page.tsx).
 * Renders AccountSettingsView so the user stays in the admin shell; only metadata differs
 * across twins. Do NOT merge the twins: nav link resolution lives in useNavState, not here.
 * Auth gate: inherited from the admin layout's requireRole("admin").
 * Pattern: .claude/skills/project-standards/reference/frontend-ui.md (Pattern 5).
 */

const BASE_PATH = "/admin/account";

interface PageProps {
  params: Promise<{ tab?: string[] }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { tab } = await params;
  const t = tab?.[0];
  const label =
    t && isAccountTab(t) ? ACCOUNT_TAB_LABELS[t] : ACCOUNT_TAB_LABELS[DEFAULT_ACCOUNT_TAB];
  const description =
    "Manage your account: update your profile, security settings, and appearance preferences without leaving the admin area.";
  return {
    title: `Account – ${label}`,
    description,
    openGraph: { title: `Account – ${label}`, description },
  };
}

export default async function AdminAccountPage({ params }: PageProps) {
  const { tab } = await params;
  return AccountRoutePage({ tab, basePath: BASE_PATH });
}
