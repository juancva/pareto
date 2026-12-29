import type { Metadata } from "next";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main id="main-content" className="min-h-svh">
      <AuthSplitLayout>{children}</AuthSplitLayout>
    </main>
  );
}
