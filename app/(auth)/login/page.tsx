import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { AuthSplitLayout } from "@/components/auth-split-layout";
import { LoginToggle } from "@/components/login-toggle";

export const metadata: Metadata = {
  title: "Login",
};

export default async function Page() {
  const supabase = await createClient();
  const { data: settings } = await supabase.rpc("get_public_app_settings");
  const supportEmail =
    (settings?.find((s: { key: string }) => s.key === "support_email")?.value as
      | string
      | undefined) ?? "support@example.com";

  return (
    <AuthSplitLayout>
      <LoginToggle supportEmail={supportEmail} />
    </AuthSplitLayout>
  );
}
