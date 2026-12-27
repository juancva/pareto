import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ADMIN_ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  redirect(ADMIN_ROUTES.dashboard);
}
