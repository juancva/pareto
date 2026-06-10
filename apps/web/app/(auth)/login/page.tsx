import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { LoginToggle } from "@/components/auth/login-toggle";
import { Skeleton } from "@/components/ui/skeleton";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";

export const metadata: Metadata = {
  title: "Login",
};

function LoginToggleSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-9 w-full" />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-9 w-full" />
      </div>
      <Skeleton className="h-9 w-full" />
    </div>
  );
}

export default async function Page() {
  const { supportEmail, magicLinkEnabled } = await getPublicAppSettings();

  return (
    <AuthSplitLayout>
      <Suspense fallback={<LoginToggleSkeleton />}>
        <LoginToggle supportEmail={supportEmail} magicLinkEnabled={magicLinkEnabled} />
      </Suspense>
    </AuthSplitLayout>
  );
}
