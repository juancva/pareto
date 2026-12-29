"use client";

import { useState } from "react";
import { Mail } from "lucide-react";
import { createClient } from "@repo/db";
import { emailOnlySchema, type EmailOnlyValues } from "@repo/validators";
import { env } from "@/lib/env";
import { requestAccountEmail } from "@/lib/auth/request-account-email";
import { useHumanCheck } from "@/lib/auth/use-human-check";
import { useResend } from "@/lib/auth/use-resend";
import { useReturnUrl } from "@/lib/auth/use-return-url";
import { useSubmitForm } from "@/lib/forms/use-submit-form";
import { AuthFormError } from "@/components/auth/auth-form-error";
import { EmailField } from "@/components/auth/email-field";
import { FormAlert } from "@/components/form-alert";
import { SubmitForm } from "@/components/submit-form";
import { Button } from "@/components/ui/button";

interface MagicLinkFormProps {
  initialEmail?: string;
  onEmailChange: (email: string) => void;
  onSwitchToPassword: () => void;
}

function sendMagicLink(email: string, returnUrl: string | null, captchaToken?: string) {
  const confirmPage = new URL("/confirm", env.NEXT_PUBLIC_SITE_URL);
  if (returnUrl) confirmPage.searchParams.set("next", returnUrl);
  return requestAccountEmail("magic-link", () =>
    createClient().auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: confirmPage.href,
        shouldCreateUser: false,
        captchaToken,
      },
    }),
  );
}

export function MagicLinkForm({
  initialEmail = "",
  onEmailChange,
  onSwitchToPassword,
}: MagicLinkFormProps) {
  const [sentToEmail, setSentToEmail] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-6">
      {sentToEmail === null ? (
        <RequestMagicLink
          initialEmail={initialEmail}
          onEmailChange={onEmailChange}
          onSent={setSentToEmail}
          onSwitchToPassword={onSwitchToPassword}
        />
      ) : (
        <MagicLinkSent email={sentToEmail} onSwitchToPassword={onSwitchToPassword} />
      )}
    </div>
  );
}

function UsePasswordButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center rounded-sm px-2 text-sm underline underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none"
    >
      Use password instead
    </button>
  );
}

function RequestMagicLink({
  initialEmail,
  onEmailChange,
  onSent,
  onSwitchToPassword,
}: {
  initialEmail: string;
  onEmailChange: (email: string) => void;
  onSent: (email: string) => void;
  onSwitchToPassword: () => void;
}) {
  const returnUrl = useReturnUrl();
  const { humanCheck, asHuman } = useHumanCheck();
  const { form, isSubmitting, submit } = useSubmitForm<EmailOnlyValues>({
    source: "magic-link",
    schema: emailOnlySchema,
    defaultValues: { email: initialEmail },
    onSubmit: async ({ email }) => {
      await asHuman((captchaToken) => sendMagicLink(email, returnUrl, captchaToken));
      onSent(email);
    },
  });

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Sign in without password</h1>
        <p className="text-muted-foreground text-sm">
          Enter your email and we&apos;ll send you a magic link to sign in instantly.
        </p>
      </div>

      <SubmitForm form={form} submit={submit}>
        <div
          className="flex flex-col gap-6"
          onChange={() => onEmailChange(form.getValues("email"))}
        >
          <EmailField control={form.control} name="email" autoFocus />
          {humanCheck}
          <AuthFormError form={form} />
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Sending..." : "Send magic link"}
          </Button>
        </div>

        <div className="mt-4 text-center text-sm">
          <UsePasswordButton onClick={onSwitchToPassword} />
        </div>
      </SubmitForm>
    </>
  );
}

function MagicLinkSent({
  email,
  onSwitchToPassword,
}: {
  email: string;
  onSwitchToPassword: () => void;
}) {
  const returnUrl = useReturnUrl();
  const { resend, isSending, wasSent, secondsLeft, problem, humanCheck } = useResend({
    source: "magic-link",
    send: (captchaToken) => sendMagicLink(email, returnUrl, captchaToken),
  });

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Check your inbox</h1>
        <div role="status" className="text-muted-foreground flex flex-col gap-2 text-sm">
          <p>
            {"If "}
            <span className="text-foreground font-medium">{email}</span>
            {
              " is associated with an account, you'll receive a magic link to sign in. Click the link in the email to continue."
            }
          </p>
          {wasSent && (
            <p className="text-foreground">
              If this address has an account, a new link is on its way. Only the latest one works.
            </p>
          )}
        </div>
      </div>

      <div className="bg-muted flex items-start gap-3 rounded-lg p-4">
        <Mail className="text-muted-foreground mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <p className="text-foreground text-sm">
          The link expires in 60 minutes. Check your spam folder if you don&apos;t see it.
        </p>
      </div>

      {humanCheck}
      <FormAlert message={problem} />

      <div className="flex flex-col gap-3">
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={secondsLeft > 0 || isSending}
          onClick={resend}
        >
          {isSending
            ? "Sending..."
            : secondsLeft > 0
              ? `Resend in ${secondsLeft}s`
              : "Resend magic link"}
        </Button>

        <UsePasswordButton onClick={onSwitchToPassword} />
      </div>
    </>
  );
}
