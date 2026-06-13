import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ADMIN_ROUTES } from "@/lib/routes";

// Redirect-only route: never indexed (no user-facing content of its own).
export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  redirect(ADMIN_ROUTES.dashboard);
}
