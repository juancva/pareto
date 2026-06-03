import type { Metadata } from "next";
import { redirect } from "next/navigation";

// Redirect-only route: never indexed (no user-facing content of its own).
export const metadata: Metadata = {
  title: "Legal",
  robots: { index: false, follow: false },
};

export default function LegalIndexPage() {
  redirect("/legal/terms");
}
