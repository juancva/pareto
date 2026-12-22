import type { Metadata } from "next";
import type { EmailOtpType } from "@supabase/supabase-js";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { ConfirmLinkForm } from "@/components/auth/confirm-link-form";
import { ContinuingAcceptsTerms } from "@/components/auth/terms-consent";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isSignupLink } from "@/lib/auth/confirm-link";
import { CONSENT_CONFIG } from "@/lib/auth/consent-config";
import { currentVersions } from "@/lib/auth/current-versions";
import { readPublishedDocuments } from "@/lib/auth/record-consent";
import { requireConfirmLink } from "@/lib/auth/require-confirm-link";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Confirm it's you" };

interface LinkCopy {
  description: string;
  button: string;
}

const CONFIRM_SIGNUP: LinkCopy = {
  description: "Confirm your email address to finish setting up your account.",
  button: "Confirm email",
};

const COPY_BY_TYPE: Record<EmailOtpType, LinkCopy> = {
  signup: CONFIRM_SIGNUP,
  email: CONFIRM_SIGNUP,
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
    description: "Confirm this address as the new email for your account.",
    button: "Confirm new email",
  },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { link, params } = requireConfirmLink(Object.entries(await searchParams));

  const supabase = await createClient();
  const {
    data: { user: signedInUser },
  } = await supabase.auth.getUser();

  const copy = COPY_BY_TYPE[link.type];
  const requestedConsent = params.get("consent");
  const asksForConsent =
    CONSENT_CONFIG.enabled &&
    isSignupLink(link.type) &&
    readPublishedDocuments(requestedConsent) !== null;
  const consent = asksForConsent ? currentVersions() : requestedConsent;
  const fields = {
    token_hash: link.tokenHash,
    type: link.type,
    next: link.next,
    ...(consent && { consent }),
    ...(params.get("welcome") === "1" && { welcome: "1" }),
  };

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
            fields={fields}
            terms={asksForConsent && <ContinuingAcceptsTerms />}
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
