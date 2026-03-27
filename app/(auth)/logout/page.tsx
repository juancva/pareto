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

  return null;
}
