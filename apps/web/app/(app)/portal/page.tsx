import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { NoWorkspace } from "@/components/workspaces/no-workspace";
import { requireActiveUser } from "@/lib/auth/guards";
import { failPage } from "@/lib/errors/fail-page";
import { LAST_WORKSPACE_COOKIE } from "@/lib/workspaces/last-visited";
import { workspaceRoot } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Portal",
  description: "Opens the last workspace you visited.",
  robots: { index: false, follow: false },
};

export default async function PortalPage() {
  await requireActiveUser();
  const lastVisited = (await cookies()).get(LAST_WORKSPACE_COOKIE)?.value;
  const supabase = await createClient();
  const { data: publicId, error } = await supabase.rpc("open_my_workspace", {
    p_last_visited: lastVisited,
  });
  if (error) throw failPage("portal/landing", error);
  if (publicId) redirect(workspaceRoot(publicId));

  return <NoWorkspace />;
}
