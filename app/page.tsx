import { AuthButton } from "@/components/auth-button";
import { ThemeSwitcher } from "@/components/theme-switcher";
import Link from "next/link";
import { Suspense } from "react";

export default function Home() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-8 p-8">
      <div className="flex flex-col items-center gap-4 text-center">
        <h1 className="text-4xl font-bold tracking-tight">Blueprint</h1>
        <p className="text-muted-foreground max-w-md">
          Pareto boilerplate for Next.js + Supabase apps. Fork this and start
          building.
        </p>
      </div>
      <div className="flex items-center gap-4">
        <Suspense>
          <AuthButton />
        </Suspense>
        <ThemeSwitcher />
      </div>
      <nav className="flex gap-4 text-sm text-muted-foreground">
        <Link href="/login" className="hover:underline">
          Login
        </Link>
        <Link href="/sign-up" className="hover:underline">
          Sign up
        </Link>
      </nav>
    </main>
  );
}
