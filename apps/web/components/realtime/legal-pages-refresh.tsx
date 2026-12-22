import { RealtimeRefreshListener } from "@/components/realtime/realtime-refresh-listener";

export function LegalPagesRefresh() {
  return <RealtimeRefreshListener channel="legal-pages-updates" event="legal_page_changed" />;
}
