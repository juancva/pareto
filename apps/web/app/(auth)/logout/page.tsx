"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { performLogout } from "@/lib/auth/logout";

export default function LogoutPage() {
  const router = useRouter();

  useEffect(() => {
    performLogout().finally(() => {
      router.push("/login");
    });
  }, [router]);

  return (
    <div className="flex min-h-svh items-center justify-center">
      <p className="text-muted-foreground text-sm" role="status">
        Signing out...
      </p>
    </div>
  );
}
