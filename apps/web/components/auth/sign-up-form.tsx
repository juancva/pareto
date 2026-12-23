"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import type { UseFormReturn } from "react-hook-form";
import { cn } from "@repo/utils";
import { createClient } from "@repo/db";
import { AppError, toAppError } from "@repo/db/errors";
import { reportFailure } from "@/lib/errors/report-failure";
import { unwrapAction } from "@/lib/actions/types";
import { checkShownTerms } from "@/lib/auth/check-shown-terms";
import { useAuthForm } from "@/lib/auth/use-auth-form";
import { signUpSchema, type SignUpValues } from "@repo/validators";
import { authPageHref } from "@/lib/auth/auth-page-href";
import { validateRedirectUrl, DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { requestWelcomeEmail } from "@/lib/auth/request-welcome-email";
import { signupRedirectTo } from "@/lib/auth/signup-redirect";
import { recordConsent } from "@/lib/auth/server-actions";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { AuthFormError } from "@/components/auth/auth-form-error";
import { ConfirmPasswordField } from "@/components/auth/confirm-password-field";
import { EmailField } from "@/components/auth/email-field";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { PasswordFieldGroup } from "@/components/auth/password-field-group";
import { TermsConsent } from "@/components/auth/terms-consent";

async function createAccount({ email, password }: SignUpValues, emailRedirectTo: string) {
  const { data, error } = await createClient().auth.signUp({
    email,
    password,
    options: { emailRedirectTo },
  });
  const emailIsTaken = error
    ? toAppError(error).code === "email_exists"
    : data.user?.identities?.length === 0;
  if (emailIsTaken) throw new AppError("sign_up_refused", { cause: error ?? undefined });
  if (error) throw error;
  return data;
}

async function sendWelcomeEmail(): Promise<void> {
  const { error } = await requestWelcomeEmail(createClient());
  if (error) reportFailure("sign-up.welcome-email", error);
}

async function recordSignupConsent(acceptedVersions: string | null): Promise<void> {
  const failure = await recordConsent(acceptedVersions).then(
    ({ error }) => error,
    (thrown: unknown) => thrown,
  );
  if (failure) {
    reportFailure("sign-up.consent", new Error("The consent was not recorded"), { failure });
  }
}

interface SignUpFormProps extends React.ComponentPropsWithoutRef<"div"> {
  shownVersions: string | null;
}

export function SignUpForm({ shownVersions, className, ...props }: SignUpFormProps) {
  const asksForTerms = shownVersions !== null;
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawReturn = searchParams.get("return-url") ?? searchParams.get("returnUrl");
  const returnUrl = validateRedirectUrl(rawReturn, DEFAULT_AUTHENTICATED_ROUTE);

  const [acceptedVersions, setAcceptedVersions] = useState<string | null>(null);
  const termsAccepted = !asksForTerms || acceptedVersions === shownVersions;
  const [termsError, setTermsError] = useState(false);

  const { form, isSubmitting, submit } = useAuthForm<SignUpValues>({
    source: "sign-up",
    schema: signUpSchema,
    defaultValues: {
      email: searchParams.get("email") ?? "",
      password: "",
      confirmPassword: "",
    },
    onSubmit: async (values) => {
      if (!termsAccepted) {
        setTermsError(true);
        return;
      }
      const check = await checkShownTerms(acceptedVersions);
      if (check.error?.code === "terms_changed") {
        setAcceptedVersions(null);
        router.refresh();
      }
      unwrapAction(check);
      const { session } = await createAccount(values, signupRedirectTo(returnUrl));
      if (!session) {
        router.push(authPageHref("/sign-up-success", { returnUrl }));
        return;
      }
      void recordSignupConsent(acceptedVersions);
      void sendWelcomeEmail();
      router.push(returnUrl);
    },
  });

  const email = form.watch("email");

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Sign up</h1>
        <p className="text-muted-foreground text-sm">Create a new account</p>
      </div>
      <Form {...form}>
        <form onSubmit={submit} noValidate>
          <div className="flex flex-col gap-6">
            <SignUpFields form={form} />
            {asksForTerms && (
              <TermsConsent
                checked={termsAccepted}
                onCheckedChange={(checked) => {
                  setAcceptedVersions(checked ? shownVersions : null);
                  if (checked) setTermsError(false);
                }}
                isMissing={termsError}
              />
            )}
            <AuthFormError form={form} />
            <Button type="submit" className="w-full" disabled={isSubmitting || !termsAccepted}>
              {isSubmitting ? "Creating an account..." : "Sign up"}
            </Button>
          </div>
          <LoginLink href={authPageHref("/login", { email, returnUrl })} />
          <OAuthButtons shownVersions={shownVersions} returnUrl={returnUrl} className="mt-4" />
        </form>
      </Form>
    </div>
  );
}

function SignUpFields({ form }: { form: UseFormReturn<SignUpValues> }) {
  return (
    <>
      <EmailField control={form.control} name="email" autoFocus />
      <PasswordFieldGroup
        control={form.control}
        name="password"
        label="Password"
        required
        onChange={(e, field) => {
          field.onChange(e);
          const confirm = form.getValues("confirmPassword");
          if (confirm) form.trigger("confirmPassword");
        }}
      />
      <ConfirmPasswordField
        control={form.control}
        name="confirmPassword"
        label="Confirm password"
      />
    </>
  );
}

function LoginLink({ href }: { href: string }) {
  return (
    <div className="mt-4 text-center text-sm">
      Already have an account?{" "}
      <Link href={href} className="underline underline-offset-4">
        Login
      </Link>
    </div>
  );
}
