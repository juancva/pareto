import { AuthButton } from "@/components/auth-button";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAuth } from "@/lib/auth/guards";
import Link from "next/link";
import { Suspense } from "react";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  await requireAuth();
  return (
    <div className="flex min-h-screen flex-col items-center">
      <header className="border-b-foreground/10 flex h-16 w-full justify-center border-b">
        <nav
          aria-label="Main"
          className="flex w-full max-w-5xl items-center justify-between p-3 px-5 text-sm"
        >
          <div className="flex items-center gap-5 font-semibold">
            <Link href={"/"}>Blueprint</Link>
          </div>
          <div className="flex items-center gap-4">
            <Suspense fallback={<Skeleton className="h-9 w-20" />}>
              <AuthButton />
            </Suspense>
            <ThemeSwitcher />
          </div>
        </nav>
      </header>
      <main
        id="main-content"
        className="flex w-full max-w-5xl flex-1 flex-col items-center gap-8 p-5"
      >
        {children}
      </main>
    </div>
  );
}
