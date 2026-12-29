import type { Metadata } from "next";
import { UpdatePasswordForm } from "@/components/auth/update-password-form";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";

export const metadata: Metadata = { title: "Reset password" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ recovery?: string }>;
}) {
  const { recovery } = await searchParams;

  return (
    <AuthSplitLayout>
      <UpdatePasswordForm recoveredUserId={recovery} />
    </AuthSplitLayout>
  );
}
