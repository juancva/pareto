"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { UseFormReturn } from "react-hook-form";
import { createClient } from "@repo/db";
import { AppError, toAppError } from "@repo/db/errors";
import { reportFailure } from "@/lib/errors/report-failure";
import { unwrapAction } from "@/lib/actions/types";
import { checkShownTerms } from "@/lib/auth/server-actions";
import { useAuthForm } from "@/lib/auth/use-auth-form";
import { signUpSchema, type SignUpValues } from "@repo/validators";
import { authPageHref } from "@/lib/auth/auth-page-href";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { requestWelcomeEmail } from "@/lib/auth/request-welcome-email";
import { sendSignupConsent } from "@/lib/auth/send-signup-consent";
import { useHumanCheck } from "@/lib/auth/use-human-check";
import { useReturnUrl } from "@/lib/auth/use-return-url";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { AuthFormError } from "@/components/auth/auth-form-error";
import { ConfirmPasswordField } from "@/components/auth/confirm-password-field";
import { EmailField } from "@/components/auth/email-field";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { PasswordFieldGroup } from "@/components/auth/password-field-group";
import { SignUpCodeStep } from "@/components/auth/sign-up-code-step";
import { TermsConsent } from "@/components/auth/terms-consent";
import { keepFocusOnPress } from "@/lib/keep-focus-on-press";

async function createAccount({ email, password }: SignUpValues, captchaToken?: string) {
  const { data, error } = await createClient().auth.signUp({
    email,
    password,
    options: { captchaToken },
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

function useTermsAcceptance(shownVersions: string | null) {
  const [acceptedVersions, setAcceptedVersions] = useState<string | null>(null);
  const [isMissing, setIsMissing] = useState(false);
  const checkboxRef = useRef<HTMLButtonElement>(null);
  const isAccepted = shownVersions === null || acceptedVersions === shownVersions;

  return {
    acceptedVersions,
    isAccepted,
    isMissing,
    checkboxRef,
    demand: () => {
      setIsMissing(true);
      checkboxRef.current?.focus();
    },
    forget: () => setAcceptedVersions(null),
    change: (checked: boolean) => {
      setAcceptedVersions(checked ? shownVersions : null);
      if (checked) setIsMissing(false);
    },
  };
}

function useSignUp(shownVersions: string | null) {
  const router = useRouter();
  const returnUrl = useReturnUrl();
  const destination = returnUrl ?? DEFAULT_AUTHENTICATED_ROUTE;
  const terms = useTermsAcceptance(shownVersions);
  const [awaitingCode, setAwaitingCode] = useState<SignUpValues | null>(null);
  const { humanCheck, asHuman } = useHumanCheck();

  const recordNewAccount = () => {
    void sendSignupConsent(terms.acceptedVersions);
    void sendWelcomeEmail();
  };

  const authForm = useAuthForm<SignUpValues>({
    source: "sign-up",
    schema: signUpSchema,
    defaultValues: { email: "", password: "", confirmPassword: "" },
    onSubmit: async (values) => {
      if (!terms.isAccepted) {
        terms.demand();
        return;
      }
      const check = await checkShownTerms(terms.acceptedVersions);
      if (check.error?.code === "terms_changed") {
        terms.forget();
        router.refresh();
      }
      unwrapAction(check);
      const { session } = await asHuman((token) => createAccount(values, token));
      if (!session) return setAwaitingCode(values);
      recordNewAccount();
      router.push(destination);
    },
  });

  return {
    ...authForm,
    terms,
    humanCheck,
    returnUrl,
    destination,
    awaitingCode,
    recordNewAccount,
    changeEmail: () => setAwaitingCode(null),
  };
}

export function SignUpForm({ shownVersions }: { shownVersions: string | null }) {
  const router = useRouter();
  const { form, isSubmitting, submit, terms, humanCheck, returnUrl, destination, ...signUp } =
    useSignUp(shownVersions);

  if (signUp.awaitingCode) {
    return (
      <div className="flex flex-col gap-5">
        <SignUpCodeStep
          email={signUp.awaitingCode.email}
          password={signUp.awaitingCode.password}
          onEmailProved={signUp.recordNewAccount}
          onFinished={() => router.push(destination)}
          onSessionLost={() => router.push("/forgot-password")}
          onChangeEmail={signUp.changeEmail}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Sign up</h1>
        <p className="text-muted-foreground text-sm">Create a new account</p>
      </div>
      <Form {...form}>
        <form method="post" onSubmit={submit} onMouseDown={keepFocusOnPress} noValidate>
          <div className="flex flex-col gap-6">
            <SignUpFields form={form} />
            {shownVersions !== null && (
              <TermsConsent
                checkboxRef={terms.checkboxRef}
                checked={terms.isAccepted}
                onCheckedChange={terms.change}
                isMissing={terms.isMissing}
              />
            )}
            {humanCheck}
            <AuthFormError form={form} />
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? "Creating an account..." : "Sign up"}
            </Button>
          </div>
          <LoginLink href={authPageHref("/login", returnUrl)} />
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
