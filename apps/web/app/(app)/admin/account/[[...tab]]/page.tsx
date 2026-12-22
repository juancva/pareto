import type { Metadata } from "next";
import { ACCOUNT_TAB_LABELS, DEFAULT_ACCOUNT_TAB, isAccountTab } from "@/lib/routes";
import { AccountRoutePage } from "@/components/account/account-route-page";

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
