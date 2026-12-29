"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@repo/db";
import { AppError, toAppError } from "@repo/db/errors";
import { reportFailure } from "@/lib/errors/report-failure";
import { unwrapAction } from "@/lib/actions/types";
import { checkShownTerms } from "@/lib/auth/server-actions";
import { signUpSchema, type SignUpValues } from "@repo/validators";
import { authPageHref } from "@/lib/auth/auth-page-href";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { requestWelcomeEmail } from "@/lib/auth/request-welcome-email";
import { sendSignupConsent } from "@/lib/auth/send-signup-consent";
import { useHumanCheck } from "@/lib/auth/use-human-check";
import { useReturnUrl } from "@/lib/auth/use-return-url";
import { useSubmitForm } from "@/lib/forms/use-submit-form";
import { Button } from "@/components/ui/button";
import { AuthFormError } from "@/components/auth/auth-form-error";
import { EmailField } from "@/components/auth/email-field";
import { NEW_PASSWORD_ERRORS, NewPasswordFields } from "@/components/auth/new-password-fields";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { SignUpCodeStep } from "@/components/auth/sign-up-code-step";
import { TermsConsent } from "@/components/auth/terms-consent";
import { SubmitForm } from "@/components/submit-form";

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

  const authForm = useSubmitForm<SignUpValues>({
    source: "sign-up",
    schema: signUpSchema,
    defaultValues: { email: "", password: "", confirmPassword: "" },
    fieldOf: { ...NEW_PASSWORD_ERRORS, invalid_email: "email" },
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
      return "leaving";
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
          onSessionLost={() => router.push(authPageHref("/forgot-password", returnUrl))}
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
      <SubmitForm form={form} submit={submit}>
        <div className="flex flex-col gap-6">
          <EmailField control={form.control} name="email" autoFocus />
          <NewPasswordFields label="Password" />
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
      </SubmitForm>
    </div>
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
