import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Legal",
  robots: { index: false, follow: false },
};

export default function LegalIndexPage() {
  redirect("/legal/terms");
}
