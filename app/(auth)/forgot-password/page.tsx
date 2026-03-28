import { Suspense } from "react";
import { ForgotPasswordForm } from "@/components/forgot-password-form";

export default function Page() {
  return (
    <Suspense>
      <ForgotPasswordForm />
    </Suspense>
  );
}
