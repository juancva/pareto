import type { Metadata } from "next";
import { RealtimeRefreshListener } from "@/components/realtime/realtime-refresh-listener";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main id="main-content" className="min-h-svh">
      <RealtimeRefreshListener channel="legal-pages-updates" event="legal_page_changed" />
      {children}
    </main>
  );
}
