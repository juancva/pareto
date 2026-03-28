import { AuthButton } from "@/components/auth-button";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import { Suspense } from "react";

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col items-center">
      <header className="w-full flex justify-center border-b border-b-foreground/10 h-16">
        <nav aria-label="Main" className="w-full max-w-5xl flex justify-between items-center p-3 px-5 text-sm">
          <div className="flex gap-5 items-center font-semibold">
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
      <main className="flex-1 w-full flex flex-col gap-20 items-center max-w-5xl p-5">
        {children}
      </main>
    </div>
  );
}
