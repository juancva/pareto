import { LegalDraftsProvider } from "@/components/admin/legal-drafts-provider";

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return <LegalDraftsProvider>{children}</LegalDraftsProvider>;
}
