import { RealtimeOrganizations } from "@/components/organizations/realtime-organizations";

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <RealtimeOrganizations />
      {children}
    </>
  );
}
