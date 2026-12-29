import { AuthFormSkeleton } from "@/components/auth/auth-form-skeleton";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";

export default function AuthLoading() {
  return (
    <AuthSplitLayout>
      <AuthFormSkeleton />
    </AuthSplitLayout>
  );
}
