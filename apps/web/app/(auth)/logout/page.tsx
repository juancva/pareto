"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { performLogout } from "@/lib/auth/logout";

const LOGOUT_TIMEOUT_MS = 5_000;

export default function LogoutPage() {
  const router = useRouter();

  useEffect(() => {
    const timeout = setTimeout(() => {
      router.push("/login");
    }, LOGOUT_TIMEOUT_MS);

    performLogout().finally(() => {
      clearTimeout(timeout);
      router.push("/login");
    });

    return () => clearTimeout(timeout);
  }, [router]);

  return (
    <div className="flex min-h-svh items-center justify-center">
      <p className="text-muted-foreground text-sm" role="status">
        Signing out...
      </p>
    </div>
  );
}
