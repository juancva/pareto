import type { Metadata } from "next";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { ConfirmLinkForm } from "@/components/auth/confirm-link-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ConfirmLinkType } from "@/lib/auth/confirm-link";
import { requireConfirmLink } from "@/lib/auth/require-confirm-link";
import { getShownVersions } from "@/lib/legal/published-documents";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Confirm it's you" };

interface LinkCopy {
  description: string;
  button: string;
}

const COPY_BY_TYPE: Record<ConfirmLinkType, LinkCopy> = {
  recovery: {
    description: "Continue to choose a new password for your account.",
    button: "Continue",
  },
  invite: {
    description: "Accept the invitation to join and open your account.",
    button: "Accept invitation",
  },
  magiclink: { description: "Sign in to your account on this device.", button: "Sign in" },
  email_change: {
    description:
      "This changes the email you sign in with. Approve it only if you asked for this change.",
    button: "Approve email change",
  },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const link = requireConfirmLink(await searchParams);

  const supabase = await createClient();
  const {
    data: { user: signedInUser },
  } = await supabase.auth.getUser();

  const copy = COPY_BY_TYPE[link.type];
  const shownVersions = link.type === "invite" ? await getShownVersions() : null;

  return (
    <AuthSplitLayout>
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">
            <h1>Confirm it&rsquo;s you</h1>
          </CardTitle>
          <CardDescription>{copy.description}</CardDescription>
        </CardHeader>
        <CardContent>
          <ConfirmLinkForm
            buttonLabel={copy.button}
            link={link}
            shownVersions={shownVersions}
            warning={
              signedInUser && (
                <Alert>
                  <AlertDescription>
                    You are signed in as {signedInUser.email ?? "another account"}. If this link
                    belongs to a different account, continuing replaces that session. Continue only
                    if you asked for this link.
                  </AlertDescription>
                </Alert>
              )
            }
          />
        </CardContent>
      </Card>
    </AuthSplitLayout>
  );
}
