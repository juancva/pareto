import { AuthCardSkeleton } from "@/components/auth/auth-form-skeleton";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";

export default function ConfirmLoading() {
  return (
    <AuthSplitLayout>
      <AuthCardSkeleton />
    </AuthSplitLayout>
  );
}
