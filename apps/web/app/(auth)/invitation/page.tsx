import type { Metadata } from "next";
import { readMyInvitation } from "@repo/hooks";
import { toAppError } from "@repo/db/errors";

import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { InvitationCard, type InvitationReading } from "@/components/organizations/invitation-card";
import { requireActiveUser } from "@/lib/auth/guards";
import { failPage } from "@/lib/errors/fail-page";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Invitation" };

async function read(code: string): Promise<InvitationReading> {
  try {
    return { invitation: await readMyInvitation(await createClient(), code) };
  } catch (error) {
    const { code: refusal } = toAppError(error);
    if (refusal === "invitation_closed" || refusal === "invitation_for_another") return { refusal };
    throw failPage("invitation", error);
  }
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { profile } = await requireActiveUser();
  const { token } = await searchParams;
  const code = typeof token === "string" ? token : "";

  return (
    <AuthSplitLayout>
      <InvitationCard code={code} email={profile.email} reading={await read(code)} />
    </AuthSplitLayout>
  );
}
