import type { Metadata } from "next";
import { AuthButton } from "@/components/auth-button";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Skeleton } from "@/components/ui/skeleton";
import { Suspense } from "react";

export const metadata: Metadata = {
  openGraph: {
    title: "Blueprint",
    description: "Pareto boilerplate for Next.js + Supabase apps.",
    type: "website",
  },
};

export default function Home() {
  return (
    <main
      id="main-content"
      className="flex min-h-screen flex-col items-center justify-center gap-8 p-8"
    >
      <div className="flex flex-col items-center gap-4 text-center">
        <h1 className="text-4xl font-bold tracking-tight">Blueprint</h1>
        <p className="text-muted-foreground max-w-md">
          Pareto boilerplate for Next.js + Supabase apps. Fork this and start building.
        </p>
      </div>
      <div className="flex items-center gap-4">
        <Suspense fallback={<Skeleton className="h-9 w-20" />}>
          <AuthButton />
        </Suspense>
        <ThemeSwitcher />
      </div>
    </main>
  );
}
