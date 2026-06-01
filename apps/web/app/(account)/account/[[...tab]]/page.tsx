import type { Metadata } from "next";
import { ACCOUNT_TAB_LABELS, DEFAULT_ACCOUNT_TAB, isAccountTab } from "@/lib/routes";
import { AccountRoutePage } from "@/components/account/account-route-page";

/**
 * Standalone account route (outside the (app) group, in its own (account) shell).
 * Metadata description differs from the admin and portal twins.
 * Auth gate: inherited from (account)/layout.tsx.
 */

const BASE_PATH = "/account";

interface PageProps {
  params: Promise<{ tab?: string[] }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { tab } = await params;
  const t = tab?.[0];
  const label =
    t && isAccountTab(t) ? ACCOUNT_TAB_LABELS[t] : ACCOUNT_TAB_LABELS[DEFAULT_ACCOUNT_TAB];
  const description =
    "Manage your profile, email address, password, active sessions, and account preferences all in one place.";
  return {
    title: `Account – ${label}`,
    description,
    openGraph: { title: `Account – ${label}`, description },
  };
}

export default async function AccountPage({ params }: PageProps) {
  const { tab } = await params;
  return AccountRoutePage({ tab, basePath: BASE_PATH });
}
