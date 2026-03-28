import { Suspense } from "react";
import { UpdatePasswordForm } from "@/components/update-password-form";
import { AuthFormSkeleton } from "@/components/auth-form-skeleton";

export default function Page() {
  return (
    <Suspense fallback={<AuthFormSkeleton />}>
      <UpdatePasswordForm />
    </Suspense>
  );
}
