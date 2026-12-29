"use client";

import { useState } from "react";
import { z } from "zod/v4";
import { Mail } from "lucide-react";
import { cn } from "@repo/utils";
import { createClient } from "@repo/db";
import { errorText } from "@repo/db/errors";
import { emailSchema } from "@repo/validators";
import { env } from "@/lib/env";
import { requestAccountEmail } from "@/lib/auth/request-account-email";
import { useAuthForm } from "@/lib/auth/use-auth-form";
import { useHumanCheck } from "@/lib/auth/use-human-check";
import { useReturnUrl } from "@/lib/auth/use-return-url";
import { reportFailure } from "@/lib/errors/report-failure";
import { useCooldown } from "@/lib/hooks/use-cooldown";
import { AuthFormError } from "@/components/auth/auth-form-error";
import { EmailField } from "@/components/auth/email-field";
import { FormAlert } from "@/components/form-alert";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { keepFocusOnPress } from "@/lib/keep-focus-on-press";

const RESEND_COOLDOWN_SECONDS = 60;

const magicLinkSchema = z.object({
  email: emailSchema,
});

type MagicLinkValues = z.infer<typeof magicLinkSchema>;

interface MagicLinkFormProps extends React.ComponentPropsWithoutRef<"div"> {
  initialEmail?: string;
  onEmailChange: (email: string) => void;
  onSwitchToPassword: () => void;
}

function sendMagicLink(email: string, returnUrl: string, captchaToken?: string) {
  return requestAccountEmail("magic-link", () =>
    createClient().auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${env.NEXT_PUBLIC_SITE_URL}/confirm?next=${encodeURIComponent(returnUrl)}`,
        shouldCreateUser: false,
        captchaToken,
      },
    }),
  );
}

export function MagicLinkForm({
  className,
  initialEmail = "",
  onEmailChange,
  onSwitchToPassword,
  ...props
}: MagicLinkFormProps) {
  const [sentToEmail, setSentToEmail] = useState<string | null>(null);

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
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
  const { form, isSubmitting, submit } = useAuthForm<MagicLinkValues>({
    source: "magic-link",
    schema: magicLinkSchema,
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

      <Form {...form}>
        <form
          method="post"
          onSubmit={submit}
          onChange={() => onEmailChange(form.getValues("email"))}
          onMouseDown={keepFocusOnPress}
          noValidate
        >
          <div className="flex flex-col gap-6">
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
        </form>
      </Form>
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
  const { humanCheck, asHuman } = useHumanCheck();
  const cooldown = useCooldown(RESEND_COOLDOWN_SECONDS);
  const [isResending, setIsResending] = useState(false);
  const [resendError, setResendError] = useState<string | null>(null);

  const handleResend = async () => {
    if (cooldown.remaining > 0 || isResending) return;
    setResendError(null);
    setIsResending(true);
    try {
      await asHuman((captchaToken) => sendMagicLink(email, returnUrl, captchaToken));
      cooldown.start();
    } catch (err) {
      setResendError(errorText(reportFailure("magic-link", err)));
    } finally {
      setIsResending(false);
    }
  };

  return (
    <>
      <div role="status" aria-live="polite" className="sr-only">
        Magic link sent. Check your inbox.
      </div>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Check your inbox</h1>
        <p className="text-muted-foreground text-sm">
          {"If "}
          <span className="text-foreground font-medium">{email}</span>
          {
            " is associated with an account, you'll receive a magic link to sign in. Click the link in the email to continue."
          }
        </p>
      </div>

      <div className="bg-muted flex items-start gap-3 rounded-lg p-4">
        <Mail className="text-muted-foreground mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <p className="text-foreground text-sm">
          The link expires in 60 minutes. Check your spam folder if you don&apos;t see it.
        </p>
      </div>

      {humanCheck}
      <FormAlert message={resendError} />

      <div className="flex flex-col gap-3">
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={cooldown.remaining > 0 || isResending}
          onClick={handleResend}
        >
          {isResending
            ? "Sending..."
            : cooldown.remaining > 0
              ? `Resend in ${cooldown.remaining}s`
              : "Resend magic link"}
        </Button>

        <UsePasswordButton onClick={onSwitchToPassword} />
      </div>
    </>
  );
}
