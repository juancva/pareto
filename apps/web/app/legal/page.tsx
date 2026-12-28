import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { legalPath } from "@/lib/legal/legal-pages";

export const metadata: Metadata = {
  title: "Legal",
  robots: { index: false, follow: false },
};

export default function LegalIndexPage() {
  redirect(legalPath("terms"));
}
