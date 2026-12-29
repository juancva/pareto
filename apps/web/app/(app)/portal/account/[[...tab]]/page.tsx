import {
  accountMetadata,
  AccountRoutePage,
  type AccountPageProps,
} from "@/components/account/account-route-page";

export const generateMetadata = accountMetadata;

export default async function PortalAccountPage({ params }: AccountPageProps) {
  return AccountRoutePage({ params, basePath: "/portal/account" });
}
