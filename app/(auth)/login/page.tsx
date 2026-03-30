import type { Metadata } from "next";
import { AuthSplitLayout } from "@/components/auth-split-layout";
import { LoginToggle } from "@/components/login-toggle";

export const metadata: Metadata = {
  title: "Login",
};

export default function Page() {
  return (
    <AuthSplitLayout>
      <LoginToggle />
    </AuthSplitLayout>
  );
}
