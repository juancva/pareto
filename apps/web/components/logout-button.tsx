"use client";

import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { performLogout } from "@/lib/auth/logout";

export function LogoutButton() {
  const router = useRouter();

  const logout = async () => {
    await performLogout();
    router.push("/login");
  };

  return <Button onClick={logout}>Logout</Button>;
}
