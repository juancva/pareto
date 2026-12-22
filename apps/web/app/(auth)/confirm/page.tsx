import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { EmailOtpType } from "@supabase/supabase-js";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { ConfirmLinkForm } from "@/components/auth/confirm-link-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { parseConfirmLink } from "@/lib/auth/confirm-link";
import { logError } from "@/lib/logging";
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
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(await searchParams)) {
    if (typeof value === "string") params.set(name, value);
  }

  const link = parseConfirmLink(params);
  if (!link) {
    void logError("auth/confirm", "Missing or invalid OTP params", {
      rawType: params.get("type")?.slice(0, 50) ?? null,
      hasTokenHash: params.has("token_hash"),
    });
    redirect("/error?reason=invalid-params");
  }

  const supabase = await createClient();
  const {
    data: { user: signedInUser },
  } = await supabase.auth.getUser();

  const copy = COPY_BY_TYPE[link.type];
  const signupFlags = ["consent", "welcome"].filter((flag) => params.get(flag) === "1");
  const fields = {
    token_hash: link.tokenHash,
    type: link.type,
    next: link.next,
    ...Object.fromEntries(signupFlags.map((flag) => [flag, "1"])),
  };

  return (
    <AuthSplitLayout>
      <Card>
        <CardHeader>
          <h1 className="sr-only">Confirm it&rsquo;s you</h1>
          <CardTitle className="text-2xl">Confirm it&rsquo;s you</CardTitle>
          <CardDescription>{copy.description}</CardDescription>
        </CardHeader>
        <CardContent>
          <ConfirmLinkForm
            buttonLabel={copy.button}
            fields={fields}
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
